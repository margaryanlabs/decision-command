import type { ChartContext } from "./chart-intelligence.ts";
import { pinnedLevelScope, comparePinnedEvidence, type PinnedChartLevel, type PinnedEvidenceReceipt } from "./chart-analyst-tools.ts";
import { advanceScenarioWatch, isScenarioWatch } from "./veto-charts-scenario-watch.ts";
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

/** Bounded historical receipts. These are local observations, never current
 * market proof, signed evidence or permission to trade. */
export const PIN_EVIDENCE_LIMIT=4;
function evidenceIdentity(context:Scope,owner:string,pin:PinnedChartLevel):string{
  const w=pin.watch;
  return JSON.stringify([pinnedLevelScope(context,owner),w.id,w.levelKind,w.threshold,w.createdAt,w.confirmationBars,pin.originValues]);
}

/** Recompute the historical verdict from exact closed-bar bytes. Reject
 * fabricated states, chronology gaps and receipts from any other pin. */
export function decodePinnedReceipt(value:unknown,context:Scope,owner:string,pin:PinnedChartLevel):PinnedEvidenceReceipt|null{
  if(!decodeSavedPin({version:1,scope:pinnedLevelScope(context,owner),level:pin},context,owner))return null;
  const row=record(value);
  if(!row||Object.keys(row).length!==5||row["identity"]!==evidenceIdentity(context,owner,pin))return null;
  const cutoff=row["cutoff"],bars=row["bars"],watch=pin.watch,span=AUTO_CHART_INTERVALS[watch.interval];
  if(typeof cutoff!=="number"||!Number.isSafeInteger(cutoff)||cutoff<=watch.anchorCloseTime||
    cutoff>4102444800001||!Array.isArray(bars)||bars.length===0||bars.length>2048)return null;
  const candles: {openTime:number;closeTime:number;open:number;high:number;low:number;close:number;volume:number;trades:number}[]=[];
  const receipts:{time:number;values:string}[]=[];
  for(const [i,value] of bars.entries()){
    const bar=record(value);
    if(!bar||Object.keys(bar).length!==2||typeof bar["values"]!=="string"||bar["values"].length>512||
      bar["time"]!==watch.anchorCloseTime+i*span)return null;
    const encoded=bar["values"];
    const fields=encoded.split("|").map(Number);
    if(fields.length!==8||fields.some(n=>!Number.isFinite(n))||fields.join("|")!==encoded)return null;
    const [openTime,closeTime,open,high,low,close,volume,trades]=fields;
    if(openTime===undefined||closeTime===undefined||open===undefined||high===undefined||low===undefined||
      close===undefined||volume===undefined||trades===undefined||
      !Number.isSafeInteger(openTime)||openTime<=0||closeTime!==bar["time"]||closeTime>=cutoff||
      ![span-1,span].includes(closeTime-openTime)||open<=0||close<=0||low<=0||
      low>Math.min(open,close)||high<Math.max(open,close)||volume<0||!Number.isSafeInteger(trades)||trades<0||
      (i===0&&encoded!==pin.originValues))return null;
    candles.push({openTime,closeTime,open,high,low,close,volume,trades});
    receipts.push({time:closeTime,values:encoded});
  }
  const observed=advanceScenarioWatch(watch,candles);
  const state=observed.status==="CONFIRMED"?"CONFIRMED":observed.consecutiveCloses===1?"ONE_CLOSE":"WAITING";
  if(observed.status==="DATA_GAP"||observed.lastEvaluatedAt!==candles.at(-1)?.closeTime||
    (cutoff-1-watch.anchorCloseTime)%span!==0||
    (observed.status==="WATCHING"&&observed.lastEvaluatedAt!==cutoff-1)||
    row["state"]!==state||row["confirmedAt"]!==observed.confirmedAt)return null;
  return Object.freeze({identity:evidenceIdentity(context,owner,pin),cutoff,state,confirmedAt:observed.confirmedAt,
    bars:Object.freeze(receipts.map(bar=>Object.freeze(bar)))});
}

/** Verify all input, not just the newest receipt. Equal-cutoff corrections
 * are retained; backwards clocks never overwrite the last observation. */
export function appendPinnedReceipt(history:unknown,current:unknown,context:Scope,owner:string,pin:PinnedChartLevel):
  {ok:true;history:readonly PinnedEvidenceReceipt[];changed:boolean}|{ok:false;reason:"INVALID"|"CLOCK_REGRESSION"}{
  if(!Array.isArray(history)||history.length>PIN_EVIDENCE_LIMIT)return {ok:false,reason:"INVALID"};
  const verified:PinnedEvidenceReceipt[]=[];
  for(const value of history){
    const next=decodePinnedReceipt(value,context,owner,pin);
    if(!next)return {ok:false,reason:"INVALID"};
    const previous=verified.at(-1);
    if(previous&&(next.cutoff<previous.cutoff||comparePinnedEvidence(previous,next)==="UNCHANGED"))return {ok:false,reason:"INVALID"};
    verified.push(next);
  }
  const next=decodePinnedReceipt(current,context,owner,pin);
  if(!next)return {ok:false,reason:"INVALID"};
  const previous=verified.at(-1)??null;
  const change=comparePinnedEvidence(previous,next);
  if(change==="CLOCK_REGRESSION")return {ok:false,reason:"CLOCK_REGRESSION"};
  if(change==="UNCHANGED"){
    // Keep the latest observed cutoff even without a changed verdict.
    if(previous&&next.cutoff>previous.cutoff)
      return {ok:true,history:Object.freeze([...verified.slice(0,-1),next]),changed:true};
    return {ok:true,history:Object.freeze(verified),changed:false};
  }
  return {ok:true,history:Object.freeze([...verified,next].slice(-PIN_EVIDENCE_LIMIT)),changed:true};
}
