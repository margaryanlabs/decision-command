/** Global WDI research only: annual official observations, not live trading quotes. */
export const WORLD_MACRO_INDICATORS = {
  "NY.GDP.MKTP.KD.ZG": { en:"GDP growth", ru:"Рост ВВП", unit:"% / year" },
  "FP.CPI.TOTL.ZG": { en:"Consumer inflation", ru:"Инфляция CPI", unit:"% / year" },
  "BN.CAB.XOKA.GD.ZS": { en:"Current account / GDP", ru:"Текущий счёт / ВВП", unit:"% of GDP" },
  "BX.KLT.DINV.WD.GD.ZS": { en:"FDI inflows / GDP", ru:"Прямые инвестиции / ВВП", unit:"% of GDP" },
} as const;
export type WorldMacroIndicator = keyof typeof WORLD_MACRO_INDICATORS;
export type WorldMacroCountry = { id:string; iso2:string; name:string; region:string; income:string };
export type WorldMacroPoint = {year:number;value:number};
export type WorldMacroSeries = {
  country:string; countryName:string; indicator:WorldMacroIndicator;
  observations:WorldMacroPoint[]; latest:WorldMacroPoint;
  source:"WORLD_BANK_WDI"; sourceUrl:string; retrievedAt:string;
  disclosure:string;
};
const object = (v:unknown):Record<string,unknown>|null =>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const nestedValue = (v:unknown):string|null => {
  const result=object(v)?.["value"];
  return typeof result==="string"&&result.length?result:null;
};
function envelope(payload:unknown):unknown[] {
  if (!Array.isArray(payload)||payload.length!==2||!Array.isArray(payload[1]))
    throw Error("WDI_UNEXPECTED_SCHEMA");
  const meta=object(payload[0]), page=meta?.["page"], pages=meta?.["pages"];
  if (typeof page!=="number"||page!==1||typeof pages!=="number"||pages!==1)
    throw Error("WDI_INCOMPLETE_RESPONSE");
  return payload[1] as unknown[];
}
export function parseWorldMacroCountries(payload:unknown):WorldMacroCountry[]{
  const rows=envelope(payload);
  if(rows.length>500)throw Error("WDI_UNEXPECTED_SCHEMA");
  const map=new Map<string,WorldMacroCountry>();
  for(const raw of rows){
    const v=object(raw); if(!v)throw Error("WDI_UNEXPECTED_SCHEMA");
    const id=v["id"], iso2=v["iso2Code"], name=v["name"];
    const region=object(v["region"]), regionId=region?.["id"];
    if(regionId==="NA")continue; // World Bank aggregates are not sovereign/economy country entries.
    if(typeof id!=="string"||!/^[A-Z]{3}$/.test(id)||
       typeof iso2!=="string"||!/^[A-Z]{2}$/.test(iso2)||
       typeof name!=="string"||!name.trim()||!nestedValue(region))throw Error("WDI_UNEXPECTED_SCHEMA");
    if(map.has(id))throw Error("WDI_DUPLICATE_COUNTRY");
    map.set(id,{id,iso2,name,region:nestedValue(region)!,income:nestedValue(v["incomeLevel"])??"Unclassified"});
  }
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export function parseWorldMacroSeries(
  payload:unknown, country:WorldMacroCountry, indicator:WorldMacroIndicator,
  nowYear:number=new Date().getUTCFullYear(),
):WorldMacroSeries {
  if(!Object.hasOwn(WORLD_MACRO_INDICATORS,indicator))throw Error("WDI_UNKNOWN_INDICATOR");
  const rows=envelope(payload);
  if(rows.length>120)throw Error("WDI_UNEXPECTED_SCHEMA");
  const points:WorldMacroPoint[]=[];
  const seen=new Set<number>();
  for(const raw of rows){
    const item=object(raw);if(!item)throw Error("WDI_UNEXPECTED_SCHEMA");
    const date=item["date"],rawValue=item["value"],sourceId=object(item["indicator"])?.["id"];
    if(item["countryiso3code"]!==country.id||sourceId!==indicator||
       typeof date!=="string"||!/^\d{4}$/.test(date))throw Error("WDI_SOURCE_MISMATCH");
    const year=Number(date);
    if(year<1960||year>nowYear)throw Error("WDI_INVALID_YEAR");
    if(seen.has(year))throw Error("WDI_DUPLICATE_YEAR");
    seen.add(year);
    if(rawValue===null)continue; // Missing year remains missing, not interpolated.
    if(typeof rawValue!=="number"||!Number.isFinite(rawValue)||Math.abs(rawValue)>1000000)
      throw Error("WDI_INVALID_VALUE");
    points.push({year,value:rawValue});
  }
  points.sort((a,b)=>a.year-b.year);
  if(!points.length)throw Error("WDI_NO_OBSERVATIONS");
  return {
    country:country.id,countryName:country.name,indicator,
    observations:points,latest:points.at(-1)!,
    source:"WORLD_BANK_WDI",sourceUrl:"https://data.worldbank.org/indicator/"+indicator+"?locations="+country.iso2,
    retrievedAt:new Date().toISOString(),
    disclosure:"World Bank, World Development Indicators (WDI); annual published observations. Dataset CC BY 4.0. " +
      "Source may revise historical values; no live market price, forecast, or trade execution signal.",
  };
}
export function compareWorldMacroSeries(a:WorldMacroSeries,b:WorldMacroSeries):
  {year:number;left:number;right:number;difference:number}|null {
  if(a.indicator!==b.indicator||a.country===b.country)return null;
  const right=new Map(b.observations.map(point=>[point.year,point.value]));
  const shared=a.observations.filter(point=>right.has(point.year));
  const latest=shared.at(-1);
  if(!latest)return null;
  const value=right.get(latest.year)!;
  return {year:latest.year,left:latest.value,right:value,difference:latest.value-value};
}
