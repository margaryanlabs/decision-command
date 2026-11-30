/** Exact-build, read-only source acceptance. Never contacts a production origin. */
import {pathToFileURL} from "node:url";
import {EYE_SOURCE_REGISTRY,readEyeSourceReceipts} from "../src/domain/eye-lite-context.ts";
import {readEyeWorkerReceipt} from "../src/domain/eye-research-run.ts";
import {readEyeAnnualSeries} from "../src/domain/eye-world-economy.ts";
import {readEyeOverview} from "../src/domain/eye-market-overview.ts";
import {readEyeDailySeries,compareEyeDaily} from "../src/domain/eye-daily-relationship.ts";

export async function probeEyeSources(base,{fetcher=fetch,clock=Date.now,requireEquities=false}={}){
  const origin=new URL(base);
  if(origin.protocol!=="http:"||origin.hostname!=="127.0.0.1"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw Error("LOCAL_BUILD_REQUIRED");
  const year=new Date(clock()).getUTCFullYear(),input={country:"USA",pair:"EURUSD",ticker:"",year};
  const request=async(path)=>{
    const response=await fetcher(new URL(path,origin),{redirect:"error",signal:AbortSignal.timeout(22000),headers:{Accept:"application/json"}});
    if(!response.ok||!/^application\/json\b/i.test(response.headers.get("content-type")??""))throw Error("SOURCE_HTTP_"+response.status);
    return response.json();
  };
  const checks=[
    ["CONTEXT_SOURCE_REGISTRY","/api/eye-lite-context",raw=>{
      const now=clock(),receipts=readEyeSourceReceipts(raw?.sourceReceipts,raw?.asOf);
      if(!Number.isSafeInteger(raw?.asOf)||raw.asOf>now+60000||now-raw.asOf>15*60000||receipts.length!==Object.keys(EYE_SOURCE_REGISTRY).length||raw.sources?.news!=="READY"||!Array.isArray(raw.news))return null;
      const news=raw.news.filter(item=>item&&["PUBLISHER_PUBLISHED","INDEX_FIRST_SEEN"].includes(item.timestampBasis)&&Number.isSafeInteger(item.publishedAt)&&Number.isSafeInteger(item.ingestedAt)&&item.publishedAt<=item.ingestedAt+60000&&item.ingestedAt<=raw.asOf&&receipts.some(r=>r.id===item.sourceAdapterId&&r.status==="READY"&&r.checkedAt===item.ingestedAt&&EYE_SOURCE_REGISTRY[r.id].kind!=="SOCIAL"&&EYE_SOURCE_REGISTRY[r.id].kind!=="CRYPTO_INDEX"));
      if(!news.length)return null;
      return {period:new Date(raw.asOf).toISOString(),points:news,providerReceipts:receipts};
    }],
    ["WDI_USA","/api/charts-world-macro?view=series&country=USA&indicator=NY.GDP.MKTP.KD.ZG",raw=>readEyeAnnualSeries(raw,"USA","NY.GDP.MKTP.KD.ZG",clock())],
    ["WDI_CHN","/api/charts-world-macro?view=series&country=CHN&indicator=FP.CPI.TOTL.ZG",raw=>readEyeAnnualSeries(raw,"CHN","FP.CPI.TOTL.ZG",clock())],
    ["TREASURY_10Y","/api/charts-us-treasury-rates?year="+year,raw=>{const r=readEyeWorkerReceipt("RATES",raw,input,clock());return r.status==="OBSERVED"?r:null;}],
    ...["EURUSD","USDJPY"].map(symbol=>["ECB_"+symbol,"/api/charts-multi-asset?symbol="+symbol+"&interval=1day",raw=>readEyeDailySeries(symbol,raw,clock())]),
    ...["WTI","BRENT","NATGAS"].map(symbol=>["EIA_"+symbol,"/api/eye-energy?symbol="+symbol,raw=>{const o=readEyeOverview(symbol,raw,clock()),d=readEyeDailySeries(symbol,raw,clock());return o&&d?d:null;}]),
    ...(requireEquities?["SPY","QQQ"].map(symbol=>["ETF_"+symbol,"/api/charts-multi-asset?symbol="+symbol+"&interval=1day",raw=>readEyeDailySeries(symbol,raw,clock())]):[])
  ];
  const values=new Map();
  const results=await Promise.all(checks.map(async([id,path,validate])=>{
    try{const result=validate(await request(path));if(!result)return {id,status:"INVALID_OR_UNAVAILABLE"};
      values.set(id,result);
      return {id,status:"OBSERVED",period:result.period??result.points?.at(-1)?.date??result.points?.at(-1)?.year??null,samples:result.points?.length??null,...(result.providerReceipts?{providerReceipts:result.providerReceipts}: {})};
    }catch{return {id,status:"UNAVAILABLE"};}
  }));
  const a=values.get("EIA_WTI"),b=values.get("EIA_BRENT");
  const relation=a&&b?compareEyeDaily(a,b,20,clock()):null;
  results.push({id:"MATCHED_ENERGY_RELATION",status:relation?.status==="MEASURED"?"OBSERVED":"INVALID_OR_UNAVAILABLE",samples:relation?.samples??0});
  return {passed:results.every(r=>r.status==="OBSERVED"),equityGate:requireEquities?"REQUIRED":"NOT_REQUESTED",results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=await probeEyeSources(process.argv[2]??"",{requireEquities:process.env.VETO_EYE_REQUIRE_LICENSED_QUOTES==="1"});
  console.log("VETO_EYE_LIVE_SOURCE_ACCEPTANCE",JSON.stringify(report));
  if(!report.passed)process.exitCode=1;
}
