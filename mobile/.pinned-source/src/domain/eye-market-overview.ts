/** Dated observations; never substitute a futures contract or index for a spot series or ETF. */
export type EyeOverviewSymbol="WTI"|"BRENT"|"NATGAS"|"SPY"|"QQQ";
export type EyeOverviewObservation={symbol:EyeOverviewSymbol;value:number;period:string;retrievedAt:string;source:string;sourceUrl:string;unit:string;change20:number|null};
const DAY=86400000;
const energy={WTI:{id:"DCOILWTICO",unit:"USD/barrel"},BRENT:{id:"DCOILBRENTEU",unit:"USD/barrel"},NATGAS:{id:"DHHNGSP",unit:"USD/MMBtu"}} as const;
const equities={SPY:"ARCX",QQQ:"XNAS"} as const;
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const num=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
function day(v:unknown,now:number,age:number):v is string{
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const t=Date.parse(v+"T00:00:00Z");
  return Number.isFinite(t)&&t<=now&&now-t<=age*DAY&&new Date(t).toISOString().slice(0,10)===v;
}
function retrieval(v:unknown,now:number,age:number):v is string{
  if(typeof v!=="string")return false;const t=Date.parse(v);
  return Number.isFinite(t)&&t>0&&t<=now+60000&&now-t<=age;
}
export function readEyeOverview(symbol:EyeOverviewSymbol,raw:unknown,now:number):EyeOverviewObservation|null{
  const x=obj(raw);if(x["ok"]!==true)return null;
  if(symbol==="WTI"||symbol==="BRENT"||symbol==="NATGAS"){
    if(x["symbol"]!==symbol||!Array.isArray(x["receipts"])||x["receipts"].length!==3)return null;
    const rows=x["receipts"].map(obj),spec=energy[symbol],r=rows.find(v=>v["id"]==="ENERGY_SPOT");
    const url="https://fred.stlouisfed.org/series/"+spec.id;
    if(!r||r["status"]!=="OBSERVED"||r["source"]!=="EIA via FRED"||r["sourceUrl"]!==url||r["detail"]!==symbol||r["unit"]!==spec.unit||!num(r["value"])||(symbol!=="WTI"&&r["value"]<0)||!day(r["period"],now,14)||!retrieval(r["retrievedAt"],now,20*60000))return null;
    const c=rows.find(v=>v["id"]==="ENERGY_RETURN20");
    const change20=c?.["status"]==="OBSERVED"&&c["period"]===r["period"]&&c["retrievedAt"]===r["retrievedAt"]&&c["source"]===r["source"]&&c["sourceUrl"]===url&&c["unit"]==="% 20 observation return"&&c["detail"]===symbol&&num(c["value"])?c["value"]:null;
    return {symbol,value:r["value"],period:r["period"],retrievedAt:r["retrievedAt"],source:"EIA via FRED",sourceUrl:url,unit:spec.unit,change20};
  }
  const s=obj(x["series"]),i=obj(s["instrument"]),mic=equities[symbol],url="https://twelvedata.com/docs";
  if(s["source"]!=="TWELVE_DATA"||s["symbol"]!==symbol||s["sourceUrl"]!==url||s["interval"]!=="1day"||s["kind"]!=="OHLC"||s["adjustment"]!=="splits"||i["id"]!=="etf:"+mic+":"+symbol||i["symbol"]!==symbol||i["mic"]!==mic||i["kind"]!=="etf"||i["currency"]!=="USD"||i["timezone"]!=="America/New_York"||!retrieval(s["retrievedAt"],now,4*60*60000)||!Array.isArray(s["points"])||s["points"].length<2||s["points"].length>180)return null;
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  const p=s["points"].map(obj);let prev=0;
  for(const row of p){const d=row["date"],t=row["timeMs"],v=row["close"];if(!day(d,now,400)||d>=today||!num(t)||t!==Date.parse(d+"T00:00:00Z")||t<=prev||!num(v)||v<=0)return null;prev=t;}
  const last=p.at(-1)!;if(!day(last["date"],now,7))return null;
  const window=p.slice(-21);
  const usable=window.length===21&&Number(last["timeMs"])-Number(window[0]!["timeMs"])<=45*DAY&&window.every((row,j)=>j===0||Number(row["timeMs"])-Number(window[j-1]!["timeMs"])<=7*DAY);
  const value=Number(last["close"]);const change20=usable?(value/Number(window[0]!["close"])-1)*100:null;
  return {symbol,value,period:last["date"],retrievedAt:s["retrievedAt"],source:"Twelve Data",sourceUrl:url,unit:"USD",change20:change20!==null&&Number.isFinite(change20)?change20:null};
}
export async function fetchEyeOverview(symbol:EyeOverviewSymbol,signal:AbortSignal,fetcher:typeof fetch=fetch,clock=Date.now):Promise<EyeOverviewObservation|null>{
  const equity=symbol==="SPY"||symbol==="QQQ";
  const path=equity?"/api/charts-multi-asset?symbol="+symbol+"&interval=1day":"/api/eye-energy?symbol="+symbol;
  try{
    const res=await fetcher(path,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),redirect:"error",headers:{Accept:"application/json"}});
    if(!res.ok||signal.aborted)return null;
    return readEyeOverview(symbol,await res.json(),clock());
  }catch{return null;}
}
