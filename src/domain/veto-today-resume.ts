import {chartLinkForMarketContext} from "./veto-charts-v74-market-links.ts";

const OWNER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE=30*86400000;
type Store=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type TodayResume={symbol:string;interval:string;savedAt:number};
export function todayResumeKey(owner:unknown):string|null{
 return typeof owner==="string"&&OWNER.test(owner)?"veto:today:resume:v1:"+owner.toLowerCase():null;
}
export function readTodayResume(store:Store,owner:unknown,now:number):TodayResume|null{
 const key=todayResumeKey(owner);
 if(!key||!Number.isSafeInteger(now)||now<=0)return null;
 try{
  const raw=store.getItem(key);
  if(!raw||raw.length>512)return null;
  const value=JSON.parse(raw);
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).sort().join(",")!=="interval,savedAt,symbol")return null;
  const {symbol,interval,savedAt}=value;
  if(typeof symbol!=="string"||typeof interval!=="string"||!Number.isSafeInteger(savedAt)||savedAt<=0||savedAt>now||now-savedAt>MAX_AGE||!chartLinkForMarketContext(symbol,interval))return null;
  return {symbol,interval,savedAt};
 }catch{return null;}
}
/** Explicit navigation preference, never proof of current market availability. */
export function saveTodayResume(store:Store,owner:unknown,symbol:string,interval:string,now:number):boolean{
 const key=todayResumeKey(owner);
 if(!key||!Number.isSafeInteger(now)||now<=0||typeof symbol!=="string"||typeof interval!=="string"||!chartLinkForMarketContext(symbol,interval))return false;
 try{
  const raw=JSON.stringify({symbol,interval,savedAt:now});
  store.setItem(key,raw);
  return store.getItem(key)===raw;
 }catch{return false;}
}
export function clearTodayResume(store:Store,owner:unknown):boolean{
 const key=todayResumeKey(owner);
 if(!key)return false;
 try{store.removeItem(key);return store.getItem(key)===null;}catch{return false;}
}
