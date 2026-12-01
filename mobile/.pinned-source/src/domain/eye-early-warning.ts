import {buildEyeEventHistory,eyeEventRevisions,type EyeEventCapture,type EyeEventRevision} from "./eye-event-history.ts";
import type {WorldEvent,WorldEventSource} from "./world-event-sources.ts";

const MAX_GAP=15*60000;
export type EyeWarningItem={
  kind:"NEW_TO_FEED"|"RETURNED_TO_FEED"|"OBSERVATION_CHANGED";
  event:WorldEvent;availableAt:number;baselineAt:number;
  revision:EyeEventRevision|null;
};
export type EyeWarningReport={
  asOf:number;capturedAt:number|null;
  state:"NO_CAPTURE"|"STALE"|"NO_COMPARABLE_SOURCE"|"OBSERVED";
  comparableSources:WorldEventSource[];items:EyeWarningItem[];
  predictiveEvidence:false;marketImpactVerified:false;
};
const blank=(asOf:number):EyeWarningReport=>({asOf,capturedAt:null,state:"NO_CAPTURE",comparableSources:[],items:[],predictiveEvidence:false,marketImpactVerified:false});
/** Change detection on adjacent retained snapshots, not a forecast, alert
 * delivery system or complete record of worldwide activity. */
export function buildEyeEarlyWarning(captures:readonly EyeEventCapture[],asOf:number):EyeWarningReport|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0||captures.length>256)return null;
  const visible=captures.filter(c=>c.capturedAt<=asOf);
  if(visible.some((c,i)=>!Number.isSafeInteger(c.capturedAt)||c.capturedAt<=0||(i>0&&visible[i-1]!.capturedAt>=c.capturedAt)))return null;
  const report=blank(asOf),latest=visible.at(-1),prior=visible.at(-2);
  if(!latest)return report;
  report.capturedAt=latest.capturedAt;
  if(asOf-latest.capturedAt>MAX_GAP){report.state="STALE";return report;}
  report.state="NO_COMPARABLE_SOURCE";
  if(!prior||latest.capturedAt-prior.capturedAt>MAX_GAP)return report;
  const history=buildEyeEventHistory(visible,asOf);
  if(!history)return null;
  const revisions=eyeEventRevisions(history,asOf);
  if(!revisions)return null;
  const latestVersions=new Map(history.map(h=>[h.id,h.versions.at(-1)]));
  const priorIds=new Set(prior.snapshot.events.map(e=>e.id));
  const previouslySeen=new Set(history.filter(h=>h.versions.some(v=>v.availableAt<latest.capturedAt)).map(h=>h.id));
  const changed=new Map(revisions.filter(v=>v.availableAt===latest.capturedAt).map(v=>[v.eventId,v]));
  for(const source of ["NASA EONET","USGS"] as const){
    const ready=(c:EyeEventCapture)=>c.snapshot.feeds.filter(f=>f.source===source&&f.state==="ready"&&f.fetchedAt===c.capturedAt&&f.count===c.snapshot.events.filter(e=>e.source===source).length).length===1;
    if(!ready(latest)||!ready(prior))continue;
    report.comparableSources.push(source);
    const ids=new Set<string>();
    for(const event of latest.snapshot.events.filter(e=>e.source===source)){
      if(ids.has(event.id))continue;
      ids.add(event.id);
      const v=latestVersions.get(event.id);
      if(!v)continue;
      const revision=changed.get(event.id);
      if(!priorIds.has(event.id)&&v.availableAt<=latest.capturedAt){
        report.items.push({kind:previouslySeen.has(event.id)?"RETURNED_TO_FEED":"NEW_TO_FEED",event:structuredClone(v.event),availableAt:latest.capturedAt,baselineAt:prior.capturedAt,revision:null});
      }else if(revision?.kind==="OBSERVATION_CHANGED"){
        report.items.push({kind:"OBSERVATION_CHANGED",event:structuredClone(v.event),availableAt:latest.capturedAt,baselineAt:prior.capturedAt,revision});
      }
    }
  }
  if(report.comparableSources.length)report.state="OBSERVED";
  report.items.sort((a,b)=>a.kind.localeCompare(b.kind)||a.event.id.localeCompare(b.event.id));
  return report;
}
