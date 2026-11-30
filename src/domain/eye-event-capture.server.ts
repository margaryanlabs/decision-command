import {buildEyeEarlyWarning} from "./eye-early-warning.ts";
import {selectEyeReplaySnapshot} from "./eye-event-replay.ts";
import type {WorldEventsSnapshot} from "./world-event-sources.ts";
import {validEyeEventObservation,buildEyeEventHistory,eyeCrossSourceReferences,eyeEventRevisions,compareEyeHistoricalEvents,type EyeHistoricalEventComparison,type EyeEventRevision,type EyeCrossSourceReference,type EyeEventCapture,type EyeEventHistory} from "./eye-event-history.ts";

const MAX_CAPTURES=256;
const stamp=(n:number)=>Number.isSafeInteger(n)&&n>0;
export type EyeCaptureView={
  storage:"PROCESS_MEMORY";state:"EMPTY"|"AVAILABLE"|"OUTSIDE_RETENTION";
  firstRetainedAt:number|null;lastRetainedAt:number|null;discardedCaptures:number;
  captures:number;history:EyeEventHistory[]|null;crossReferences:EyeCrossSourceReference[]|null;revisions:EyeEventRevision[]|null;
};
/** Server-only bounded capture buffer. Not durable, shared across instances,
 * or independently authenticated. No client-supplied capture endpoint. */
export function createEyeEventCaptureBuffer(limit=MAX_CAPTURES){
  if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_CAPTURES)throw Error("Invalid capture limit");
  const records:EyeEventCapture[]=[];
  // Record collection attempts separately from admitted snapshots. A failed
  // collection must not disappear from the evidence-comparison timeline.
  const attempts:{at:number;accepted:boolean}[]=[];
  function noteAttempt(at:number,accepted:boolean):boolean{
    if(!stamp(at)||at<=(attempts.at(-1)?.at??0))return false;
    attempts.push({at,accepted});
    if(attempts.length>MAX_CAPTURES)attempts.shift();
    return true;
  }
  let discarded=0;
  function record(snapshot:WorldEventsSnapshot,completedAt:number):boolean{
    if(!stamp(completedAt)||completedAt<=(records.at(-1)?.capturedAt??0)||completedAt<=(attempts.at(-1)?.at??0)||!snapshot||
       !Array.isArray(snapshot.events)||snapshot.events.length>140||!Array.isArray(snapshot.feeds)||snapshot.feeds.length!==2)return false;
    // Validate every raw record before ID deduplication. An invalid duplicate
    // must never hitchhike on the accepted version of the same provider ID.
    if(snapshot.events.some(e=>!validEyeEventObservation(e,completedAt))||
       snapshot.feeds.some(f=>!f||typeof f!=="object"))return false;
    const sources=["NASA EONET","USGS"] as const;
    for(const source of sources){
      const feeds=snapshot.feeds.filter(f=>f.source===source);
      if(feeds.length!==1)return false;
      const f=feeds[0]!;
      const n=snapshot.events.filter(e=>e.source===source).length;
      if(f.state==="ready"){
        if(f.fetchedAt!==completedAt||f.count!==n)return false;
      }else if(f.state!=="error"||f.fetchedAt!==null||f.count!==0||n!==0)return false;
    }
    if(!snapshot.feeds.some(f=>f.state==="ready")||snapshot.events.some(e=>!sources.some(s=>s===e.source)))return false;
    const capture={capturedAt:completedAt,snapshot:structuredClone(snapshot)};
    const validated=buildEyeEventHistory([capture],completedAt);
    if(!validated||validated.length!==new Set(snapshot.events.map(e=>e.id)).size)return false;
    if(!noteAttempt(completedAt,true))return false;
    records.push(capture);
    if(records.length>limit){records.shift();discarded++;}
    return true;
  }
  function read(asOf:number):EyeCaptureView|null{
    if(!stamp(asOf))return null;
    const first=records[0]?.capturedAt??null;
    const visible=records.filter(r=>r.capturedAt<=asOf);
    // Visible capture metadata excludes future captures; discardedCaptures is current buffer-retention metadata.
    const outside=first!==null&&asOf<first&&discarded>0;
    const history=outside?null:buildEyeEventHistory(visible,asOf);
    return {storage:"PROCESS_MEMORY",state:outside?"OUTSIDE_RETENTION":visible.length?"AVAILABLE":"EMPTY",
      firstRetainedAt:visible[0]?.capturedAt??null,lastRetainedAt:visible.at(-1)?.capturedAt??null,
      discardedCaptures:discarded,captures:visible.length,history,crossReferences:history===null?null:eyeCrossSourceReferences(history,asOf),revisions:history===null?null:eyeEventRevisions(history,asOf)};
  }
  function compare(anchorId:string,asOf:number,limit=10):EyeHistoricalEventComparison|null{
    const view=read(asOf);
    // With an evicted baseline, first-seen comparisons cannot be established.
    if(!view||view.state!=="AVAILABLE"||view.discardedCaptures>0||view.history===null)return null;
    return compareEyeHistoricalEvents(view.history,anchorId,asOf,limit);
  }
  function warning(asOf:number){
    const report=buildEyeEarlyWarning(records,asOf);
    if(!report||report.state!=="OBSERVED")return report;
    const visible=records.filter(r=>r.capturedAt<=asOf);
    const lastTwo=attempts.filter(a=>a.at<=asOf).slice(-2);
    if(lastTwo.length!==2||lastTwo.some(a=>!a.accepted)||
      lastTwo[0]!.at!==visible.at(-2)?.capturedAt||lastTwo[1]!.at!==visible.at(-1)?.capturedAt){
      return {...report,state:"NO_COMPARABLE_SOURCE" as const,comparableSources:[],items:[]};
    }
    return report;
  }
  return {record,read,compare,warning,noteRejectedCapture:(at:number)=>noteAttempt(at,false),replay:(asOf:number)=>selectEyeReplaySnapshot(records,asOf,discarded)};
}
// Only the existing trusted server ingestion path calls record().
export const eyeEventCaptureBuffer=createEyeEventCaptureBuffer();
