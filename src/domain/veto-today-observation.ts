import type {EyeMarketReport,EyeMarketLoadState} from "./eye-lite-market.ts";

const OWNER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYMBOL=/^[A-Za-z0-9_][A-Za-z0-9_-]{0,21}$/;
const MAX_AGE=7*86400000;
type Store=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type TodayObservation={source:"Hyperliquid";observedAt:number;marks:{symbol:string;markPx:number}[]};
export function todayObservationKey(owner:unknown):string|null{
 return typeof owner==="string"&&OWNER.test(owner)?"veto:today:observation:v1:"+owner.toLowerCase():null;
}
function valid(value:unknown,now:number,maxAge:number):value is TodayObservation{
 if(!Number.isSafeInteger(now)||now<=0||!value||typeof value!=="object"||Array.isArray(value))return false;
 const v=value as TodayObservation;
 if(Object.keys(v).sort().join(",")!=="marks,observedAt,source"||v.source!=="Hyperliquid"||!Number.isSafeInteger(v.observedAt)||v.observedAt<=0||v.observedAt>now||now-v.observedAt>maxAge||!Array.isArray(v.marks)||v.marks.length<1||v.marks.length>5)return false;
 const seen=new Set<string>();
 for(const m of v.marks){
  if(!m||typeof m!=="object"||Array.isArray(m)||Object.keys(m).sort().join(",")!=="markPx,symbol"||typeof m.symbol!=="string"||!SYMBOL.test(m.symbol)||seen.has(m.symbol)||typeof m.markPx!=="number"||!Number.isFinite(m.markPx)||m.markPx<=0)return false;
  seen.add(m.symbol);
 }
 return true;
}
/** Only current, already parsed upstream market observations may become a checkpoint. */
export function captureTodayObservation(report:EyeMarketReport,state:EyeMarketLoadState,symbols:readonly string[],now:number):TodayObservation|null{
 if(state!=="ready"||report.source!=="Hyperliquid"||report.upstreamStatus!=="CURRENT"||(report.status!=="READY"&&report.status!=="PARTIAL"))return null;
 const marks=[...new Set(symbols)].flatMap(symbol=>{
  const matches=report.markets.filter(m=>m.symbol===symbol);
  const m=matches[0];
  return matches.length===1&&m&&m.priceObservedAt===report.observedAt?[{symbol:m.symbol,markPx:m.markPx}]:[];
 }).slice(0,5);
 const candidate={source:"Hyperliquid" as const,observedAt:report.observedAt,marks};
 return valid(candidate,now,180000)?candidate:null;
}
export function readTodayObservation(store:Store,owner:unknown,now:number):TodayObservation|null{
 const key=todayObservationKey(owner);
 if(!key)return null;
 try{const raw=store.getItem(key);if(!raw||raw.length>2048)return null;const value:unknown=JSON.parse(raw);return valid(value,now,MAX_AGE)?value:null;}catch{return null;}
}
export function saveTodayObservation(store:Store,owner:unknown,value:unknown,now:number):boolean{
 const key=todayObservationKey(owner);
 if(!key||!valid(value,now,180000))return false;
 try{
  const previous=readTodayObservation(store,owner,now);
  if(previous&&previous.observedAt>=value.observedAt)return false;
  const raw=JSON.stringify(value);store.setItem(key,raw);return store.getItem(key)===raw;
 }catch{return false;}
}
export function clearTodayObservation(store:Store,owner:unknown):boolean{
 const key=todayObservationKey(owner);if(!key)return false;
 try{store.removeItem(key);return store.getItem(key)===null;}catch{return false;}
}
export function compareTodayObservations(previous:unknown,current:unknown,now:number){
 if(!valid(previous,now,MAX_AGE)||!valid(current,now,180000)||previous.observedAt>=current.observedAt)return [];
 return current.marks.flatMap(m=>{
  const base=previous.marks.find(p=>p.symbol===m.symbol);
  if(!base)return [];
  const changePct=(m.markPx/base.markPx-1)*100;
  return Number.isFinite(changePct)?[{symbol:m.symbol,previous:base.markPx,current:m.markPx,changePct}]:[];
 });
}
