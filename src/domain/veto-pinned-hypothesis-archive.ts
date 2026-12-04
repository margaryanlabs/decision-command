import type { ChartContext } from "./chart-intelligence.ts";
import { pinnedLevelScope, type PinnedChartLevel } from "./chart-analyst-tools.ts";
import { isScenarioWatch } from "./veto-charts-scenario-watch.ts";
import { AUTO_CHART_INTERVALS } from "./auto-chart-analysis.ts";
import { chartCandleSourceForSymbol } from "./chart-venue-capabilities.ts";
import type { WatchArchiveStore } from "./veto-watch-archive.ts";

type Scope = Pick<ChartContext,"symbol"|"interval"|"replaying">;
type PinRead = {ok:true;raw:string|null;level:PinnedChartLevel|null} | {ok:false;reason:"CORRUPT"|"UNAVAILABLE"};
type PinWrite = {ok:true;raw:string} | {ok:false;reason:"CONFLICT"|"INVALID"|"UNAVAILABLE"};

/** One explicit saved pin per account / market / timeframe, never shared with guests or Replay. */
export function pinnedArchiveKey(context:Scope,owner:string):string|null{
  if(!owner||owner==="guest"||context.replaying)return null;
  return "veto-pinned-hypothesis-v1:"+encodeURIComponent(pinnedLevelScope(context,owner));
}
function record(value:unknown):Record<string,unknown>|null{
  return value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
/** Saved bytes are untrusted. Validate the original watch and canonical origin receipt.
 * Local validation is not proof that the exchange or server signed these bytes. */
export function decodeSavedPin(value:unknown,context:Scope,owner:string):PinnedChartLevel|null{
  const row=record(value),key=pinnedArchiveKey(context,owner);
  if(!key||!row||Object.keys(row).length!==3||row["version"]!==1||
    row["scope"]!==pinnedLevelScope(context,owner))return null;
  const pin=record(row["level"]);
  if(!pin||Object.keys(pin).length!==3||!isScenarioWatch(pin["watch"]))return null;
  const watch=pin["watch"],source=chartCandleSourceForSymbol(context.symbol),origin=pin["originValues"];
  if(watch.symbol!==context.symbol||watch.interval!==context.interval||pin["source"]!==source||
    watch.status!=="WATCHING"||watch.confirmationBars!==2||watch.consecutiveCloses!==0||
    watch.lastEvaluatedAt!==watch.anchorCloseTime||watch.createdAt!==watch.anchorCloseTime+1||
    typeof origin!=="string"||origin.length>512)return null;
  const fields=origin.split("|").map(Number);
  if(fields.length!==8||fields.some(n=>!Number.isFinite(n))||fields.join("|")!==origin)return null;
  const [start,end,open,high,low,close,volume,trades]=fields;
  const span=AUTO_CHART_INTERVALS[watch.interval];
  if(start===undefined||end===undefined||open===undefined||high===undefined||low===undefined||
    close===undefined||volume===undefined||trades===undefined||!Number.isSafeInteger(start)||start<=0||
    !Number.isSafeInteger(end)||end!==watch.anchorCloseTime||end>4102444800000||
    ![span-1,span].includes(end-start)||open<=0||close<=0||low<=0||
    low>Math.min(open,close)||high<Math.max(open,close)||volume<0||!Number.isSafeInteger(trades)||trades<0)return null;
  return {watch,source,originValues:origin};
}
export function readPinnedArchive(store:WatchArchiveStore,context:Scope,owner:string):PinRead{
  const key=pinnedArchiveKey(context,owner);
  if(!key)return {ok:false,reason:"UNAVAILABLE"};
  try{
    const raw=store.getItem(key);
    if(raw===null||raw==="null")return {ok:true,raw,level:null};
    if(raw.length>8192)return {ok:false,reason:"CORRUPT"};
    const level=decodeSavedPin(JSON.parse(raw),context,owner);
    return level?{ok:true,raw,level}:{ok:false,reason:"CORRUPT"};
  }catch(error){return {ok:false,reason:error instanceof SyntaxError?"CORRUPT":"UNAVAILABLE"};}
}
/** Explicit save/forget only. Tombstone preserves the observed raw-byte CAS
 * contract; conflicting or malformed storage is never silently repaired. */
export function writePinnedArchive(store:WatchArchiveStore,context:Scope,owner:string,
 expectedRaw:string|null,level:PinnedChartLevel|null):PinWrite{
  const key=pinnedArchiveKey(context,owner);
  if(!key)return {ok:false,reason:"INVALID"};
  try{
    const before=readPinnedArchive(store,context,owner);
    if(!before.ok)return {ok:false,reason:"UNAVAILABLE"};
    if(before.raw!==expectedRaw)return {ok:false,reason:"CONFLICT"};
    const value=level===null?null:{version:1,scope:pinnedLevelScope(context,owner),level};
    if(value!==null&&!decodeSavedPin(value,context,owner))return {ok:false,reason:"INVALID"};
    const raw=JSON.stringify(value);
    if(raw.length>8192)return {ok:false,reason:"INVALID"};
    store.setItem(key,raw);
    return store.getItem(key)===raw?{ok:true,raw}:{ok:false,reason:"UNAVAILABLE"};
  }catch{return {ok:false,reason:"UNAVAILABLE"};}
}
