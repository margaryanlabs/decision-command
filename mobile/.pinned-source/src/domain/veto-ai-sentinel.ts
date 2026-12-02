export const SENTINEL_SYMBOLS=["BTCUSDT","ETHUSDT","SOLUSDT"] as const;
export type SentinelSymbol=typeof SENTINEL_SYMBOLS[number];
export type Direction="UP"|"DOWN";
export type WatchState="WATCHING"|"CONFIRMED"|"INVALIDATED"|"EXPIRED"|"DATA_GAP"|"CANCELLED";
export type MonitoringState=WatchState|"MONITORING_DISABLED"|"DATA_OVERDUE";
export const HOUR=3600000;
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hour=(v:unknown):v is number=>stamp(v)&&v%HOUR===0;
const price=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=1e12;
const horizon=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=1&&v<=24;
const direction=(v:unknown):v is Direction=>v==="UP"||v==="DOWN";
const states=new Set<unknown>(["WATCHING","CONFIRMED","INVALIDATED","EXPIRED","DATA_GAP","CANCELLED"]);
export type Anchor={symbol:SentinelSymbol;observed_ms:number;evidence_id:string;close_price:number};
export type Watch={id:string;symbol:SentinelSymbol;direction:Direction;confirmation:number;invalidation:number;hours:number;
  anchor_ms:number;created_ms:number;expires_ms:number;last_observed_ms:number;last_evidence_id:string;last_close:number;state:WatchState};
export type SentinelSnapshot={now_ms:number;monitoring_enabled:boolean;anchor:Anchor|null;watches:Watch[]};
export type Draft={symbol:SentinelSymbol;direction:Direction;confirmation:number;invalidation:number;hours:number;anchor_evidence_id:string};
export function parseSnapshot(value:unknown,symbol:SentinelSymbol,actor:string,now=Date.now()):SentinelSnapshot|null{
  const r=obj(value);
  if(!r||r["version"]!=="sentinel-watch-v1"||r["delivery"]!=="IN_APP_READ_ONLY"||
    !stamp(r["now_ms"])||Math.abs(now-r["now_ms"])>120000||typeof r["monitoring_enabled"]!=="boolean"||
    !Array.isArray(r["watches"])||r["watches"].length>40)return null;
  const cutoff=r["now_ms"], enabled=r["monitoring_enabled"];
  let anchor:Anchor|null=null;
  if(r["anchor"]!==null){
    const a=obj(r["anchor"]);
    if(!enabled||!a||a["symbol"]!==symbol||!hour(a["observed_ms"])||a["observed_ms"]>cutoff||
      !hash(a["evidence_id"])||!price(a["close_price"]))return null;
    anchor={symbol,observed_ms:a["observed_ms"],evidence_id:a["evidence_id"],close_price:a["close_price"]};
  }
  const watches:Watch[]=[],ids=new Set<string>();
  for(const item of r["watches"]){
    const w=obj(item);
    if(!w||!uuid(w["id"])||ids.has(w["id"])||w["actor"]!==actor||w["symbol"]!==symbol||
      !direction(w["direction"])||!price(w["confirmation"])||!price(w["invalidation"])||
      (w["direction"]==="UP"?w["confirmation"]<=w["invalidation"]:w["confirmation"]>=w["invalidation"])||
      !horizon(w["hours"])||!hour(w["anchor_ms"])||!stamp(w["created_ms"])||
      w["created_ms"]<w["anchor_ms"]||w["created_ms"]>=w["anchor_ms"]+HOUR||
      !hour(w["expires_ms"])||w["expires_ms"]!==w["anchor_ms"]+w["hours"]*HOUR||
      !hour(w["last_observed_ms"])||w["last_observed_ms"]<w["anchor_ms"]||w["last_observed_ms"]>cutoff||
      w["created_ms"]>cutoff||!hash(w["last_evidence_id"])||!price(w["last_close"])||!states.has(w["state"]))return null;
    ids.add(w["id"]);
    watches.push({id:w["id"],symbol,direction:w["direction"],confirmation:w["confirmation"],invalidation:w["invalidation"],
      hours:w["hours"],anchor_ms:w["anchor_ms"],created_ms:w["created_ms"],expires_ms:w["expires_ms"],
      last_observed_ms:w["last_observed_ms"],last_evidence_id:w["last_evidence_id"],last_close:w["last_close"],state:w["state"] as WatchState});
  }
  return {now_ms:cutoff,monitoring_enabled:enabled,anchor,watches};
}
export function monitoringState(w:Watch,enabled:boolean,now:number):MonitoringState{
  if(w.state!=="WATCHING")return w.state;
  if(!enabled)return "MONITORING_DISABLED";
  return now>w.last_observed_ms+HOUR+180000?"DATA_OVERDUE":"WATCHING";
}
export function draftFor(snapshot:SentinelSnapshot|null,symbol:SentinelSymbol,dir:Direction,
  confirmation:string,invalidation:string,hours:string,now:number):Draft|null{
  const a=snapshot?.anchor;
  if(!snapshot?.monitoring_enabled||!a||a.symbol!==symbol||now<a.observed_ms||now>=a.observed_ms+HOUR)return null;
  const decimal=(s:string)=>/^[0-9]+(?:[.,][0-9]+)?$/.test(s.trim())&&s.length<=32?Number(s.trim().replace(",",".")):NaN;
  const c=decimal(confirmation),i=decimal(invalidation),h=decimal(hours);
  if(!price(c)||!price(i)||!horizon(h)||!(dir==="UP"?i<a.close_price&&a.close_price<c:c<a.close_price&&a.close_price<i))return null;
  return {symbol,direction:dir,confirmation:c,invalidation:i,hours:h,anchor_evidence_id:a.evidence_id};
}
export class CreationKey{
  private current:{body:string;key:string}|null=null;
  forDraft(draft:Draft,generate:()=>string):string{
    const body=JSON.stringify(draft);
    if(this.current?.body!==body)this.current={body,key:generate()};
    return this.current.key;
  }
  clear(){this.current=null;}
}
