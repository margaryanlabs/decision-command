/** Validated annual WDI comparisons; no interpolation or mixed-year rankings. */
export const EYE_COUNTRIES={USA:["США","United States","US"],CHN:["Китай","China","CN"],DEU:["Германия","Germany","DE"],JPN:["Япония","Japan","JP"],IND:["Индия","India","IN"],GBR:["Великобритания","United Kingdom","GB"],FRA:["Франция","France","FR"],BRA:["Бразилия","Brazil","BR"],ARM:["Армения","Armenia","AM"],GEO:["Грузия","Georgia","GE"]} as const;
export type EyeCountry=keyof typeof EYE_COUNTRIES;
export const EYE_MACRO_METRICS={"NY.GDP.MKTP.KD.ZG":["Рост ВВП","GDP growth"],"FP.CPI.TOTL.ZG":["Инфляция CPI","CPI inflation"],"BN.CAB.XOKA.GD.ZS":["Текущий счёт / ВВП","Current account / GDP"],"BX.KLT.DINV.WD.GD.ZS":["Прямые инвестиции / ВВП","FDI inflows / GDP"]} as const;
export type EyeMacroIndicator=keyof typeof EYE_MACRO_METRICS;
export type EyeAnnualSeries={country:EyeCountry;indicator:EyeMacroIndicator;points:{year:number;value:number}[];sourceUrl:string;retrievedAt:string};
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
export function readEyeAnnualSeries(raw:unknown,country:EyeCountry,indicator:EyeMacroIndicator,now:number):EyeAnnualSeries|null{
  if(!Object.hasOwn(EYE_COUNTRIES,country)||!Object.hasOwn(EYE_MACRO_METRICS,indicator)||!Number.isFinite(now))return null;
  const x=obj(raw),s=obj(x["series"]),last=obj(s["latest"]);
  const sourceUrl="https://data.worldbank.org/indicator/"+indicator+"?locations="+EYE_COUNTRIES[country][2];
  if(x["ok"]!==true||x["view"]!=="series"||s["country"]!==country||s["indicator"]!==indicator||s["source"]!=="WORLD_BANK_WDI"||s["sourceUrl"]!==sourceUrl||typeof s["retrievedAt"]!=="string"||!Array.isArray(s["observations"])||s["observations"].length<1||s["observations"].length>120)return null;
  const at=Date.parse(s["retrievedAt"]),yearNow=new Date(now).getUTCFullYear();
  if(!Number.isFinite(at)||at<=0||at>now+60000||now-at>4*3600000)return null;
  const points:EyeAnnualSeries["points"]=[];let previous=1959;
  for(const value of s["observations"]){
    const p=obj(value),year=p["year"],v=p["value"];
    if(typeof year!=="number"||!Number.isInteger(year)||year<=previous||year>yearNow||typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>1000000)return null;
    previous=year;points.push({year,value:v});
  }
  const tail=points.at(-1)!;
  if(tail.year!==last["year"]||tail.value!==last["value"])return null;
  return {country,indicator,points,sourceUrl,retrievedAt:s["retrievedAt"]};
}
export function compareEyeAnnual(a:EyeAnnualSeries,b:EyeAnnualSeries){
  if(a.country===b.country||a.indicator!==b.indicator)return null;
  const other=new Map(b.points.map(p=>[p.year,p.value]));
  const matched=a.points.filter(p=>other.has(p.year)).map(p=>({year:p.year,left:p.value,right:other.get(p.year)!}));
  const latest=matched.at(-1);
  if(!latest)return null;
  return {latest,spread:latest.left-latest.right,history:matched.slice(-10)};
}
export async function fetchEyeAnnualSeries(country:EyeCountry,indicator:EyeMacroIndicator,signal:AbortSignal,fetcher:typeof fetch=fetch,clock=Date.now):Promise<EyeAnnualSeries|null>{
  if(!Object.hasOwn(EYE_COUNTRIES,country)||!Object.hasOwn(EYE_MACRO_METRICS,indicator)||signal.aborted)return null;
  const query=new URLSearchParams({view:"series",country,indicator});
  try{
    const response=await fetcher("/api/charts-world-macro?"+query,{signal:AbortSignal.any([signal,AbortSignal.timeout(22000)]),redirect:"error",headers:{Accept:"application/json"}});
    if(!response.ok||signal.aborted)return null;
    const raw:unknown=await response.json();
    return signal.aborted?null:readEyeAnnualSeries(raw,country,indicator,clock());
  }catch{return null;}
}

/** Preserve valid individual observations during a partial source failure, without a synthetic comparison. */
export function eyeAnnualAvailability(a:EyeAnnualSeries|null,b:EyeAnnualSeries|null){
  return {status:a&&b?"ready" as const:a||b?"partial" as const:"unavailable" as const,comparison:a&&b?compareEyeAnnual(a,b):null,latest:[a?.points.at(-1)??null,b?.points.at(-1)??null] as const};
}
