import {usgsEventPageId,type WorldEvent,type WorldEventsSnapshot} from "./world-event-sources.ts";

/** Read-only history of supplied captures; not a persistent archive. */
export type EyeEventCapture={capturedAt:number;snapshot:WorldEventsSnapshot};
export type EyeEventVersion={event:WorldEvent;availableAt:number};
export type EyeEventHistory={id:string;versions:EyeEventVersion[]};
const stamp=(n:number)=>Number.isSafeInteger(n)&&n>0;
const hosts={USGS:"earthquake.usgs.gov","NASA EONET":"eonet.gsfc.nasa.gov"} as const;
const prefixes={USGS:"usgs:","NASA EONET":"nasa:"} as const;
const categories=new Set(["earthquake","storm","wildfire","volcano","flood","other"]);
function valid(e:WorldEvent,at:number):boolean{
  if(!e||!Object.hasOwn(hosts,e.source)||typeof e.id!=="string"||!e.id.startsWith(prefixes[e.source])||e.id.length<=prefixes[e.source].length||e.id.length>100||typeof e.title!=="string"||!e.title.trim()||e.title.length>190||!categories.has(e.category)||!stamp(e.observedAt)||e.observedAt>at||!Number.isFinite(e.latitude)||Math.abs(e.latitude)>90||!Number.isFinite(e.longitude)||Math.abs(e.longitude)>180)return false;
  if(e.source==="USGS"&&(e.category!=="earthquake"||typeof e.magnitude!=="number"||!Number.isFinite(e.magnitude)||e.magnitude<4.5))return false;
  if(e.source==="NASA EONET"&&e.magnitude!==null)return false;
  if(e.usgsReferences!==undefined&&(e.source!=="NASA EONET"||!Array.isArray(e.usgsReferences)||e.usgsReferences.length>64||e.usgsReferences.some(u=>usgsEventPageId(u)===null)))return false;
  if(e.providerUpdatedAt!==undefined&&(e.source!=="USGS"||!stamp(e.providerUpdatedAt)||e.providerUpdatedAt<e.observedAt||e.providerUpdatedAt>at))return false;
  if(e.providerClosedAt!==undefined&&(e.source!=="NASA EONET"||!stamp(e.providerClosedAt)||e.providerClosedAt<e.observedAt||e.providerClosedAt>at))return false;
  try{const u=new URL(e.sourceUrl);return u.protocol==="https:"&&u.hostname===hosts[e.source]&&!u.username&&!u.password&&!u.port;}catch{return false;}
}
function signature(e:WorldEvent):string{
  return JSON.stringify([e.source,e.id,e.title,e.category,e.observedAt,e.latitude,e.longitude,e.magnitude,e.sourceUrl,[...new Set(e.usgsReferences??[])].sort(),e.providerUpdatedAt??null,e.providerClosedAt??null]);
}
/** Only provider-scoped IDs are identities. Different providers never merge
 * by proximity/title. Failed or missing feeds do not imply retraction.
 * Availability is the caller's capture time, not event occurrence time.
 */
export function buildEyeEventHistory(captures:readonly EyeEventCapture[],asOf:number):EyeEventHistory[]|null{
  if(!stamp(asOf)||!Array.isArray(captures)||captures.length>1000)return null;
  const admitted=captures.filter(c=>c&&stamp(c.capturedAt)&&c.capturedAt<=asOf).sort((a,b)=>a.capturedAt-b.capturedAt);
  const result=new Map<string,EyeEventHistory>();
  const seenTimes=new Set<number>();
  for(const {capturedAt,snapshot} of admitted){
    if(seenTimes.has(capturedAt)||!snapshot||!Array.isArray(snapshot.events)||snapshot.events.length>140||!Array.isArray(snapshot.feeds)||snapshot.feeds.length>2)return null;
    seenTimes.add(capturedAt);
    const seen=new Map<string,WorldEvent>();
    for(const e of snapshot.events){
      if(!valid(e,capturedAt))continue;
      const feeds=snapshot.feeds.filter(f=>f.source===e.source);
      if(feeds.length!==1)continue;
      const feed=feeds[0]!;
      if(feed.state!=="ready"||feed.fetchedAt===null||!stamp(feed.fetchedAt)||feed.fetchedAt>capturedAt||feed.fetchedAt<e.observedAt||feed.count!==snapshot.events.filter(v=>v.source===e.source).length)continue;
      const previous=seen.get(e.id);
      if(previous&&signature(previous)!==signature(e))return null;
      seen.set(e.id,e);
    }
    for(const e of seen.values()){
      const history=result.get(e.id)??{id:e.id,versions:[]};
      const last=history.versions.at(-1);
      if(!last||signature(last.event)!==signature(e))history.versions.push({event:structuredClone(e),availableAt:capturedAt});
      result.set(e.id,history);
    }
  }
  return [...result.values()].sort((a,b)=>a.id.localeCompare(b.id));
}

export type EyeCrossSourceReference={
  fromId:string;toId:string;referenceUrl:string;availableAt:number;
  relation:"EXPLICIT_SOURCE_REFERENCE";sameEventVerified:false;
};
/** References are attributed edges, never merged identities. Use the latest
 * admitted source version at the cutoff. A reference disappearing in a later
 * captured version removes the edge, not either underlying event. */
export function eyeCrossSourceReferences(history:readonly EyeEventHistory[],asOf:number):EyeCrossSourceReference[]{
  if(!stamp(asOf))return [];
  const latest=new Map<string,EyeEventVersion>();
  for(const h of history){
    const versions=h.versions.filter(v=>stamp(v.availableAt)&&v.availableAt<=asOf&&v.event.id===h.id&&valid(v.event,v.availableAt));
    const last=versions.sort((a,b)=>b.availableAt-a.availableAt)[0];
    if(last)latest.set(h.id,last);
  }
  const links:EyeCrossSourceReference[]=[];
  for(const [id,v] of latest){
    if(v.event.source!=="NASA EONET")continue;
    const references=[...new Set(v.event.usgsReferences??[])].sort();
    for(const url of references){
      const target=usgsEventPageId(url);
      if(target===null)continue;
      const other=latest.get("usgs:"+target);
      if(!other||other.event.source!=="USGS"||usgsEventPageId(other.event.sourceUrl)!==target)continue;
      links.push({fromId:id,toId:other.event.id,referenceUrl:url,availableAt:Math.max(v.availableAt,other.availableAt),relation:"EXPLICIT_SOURCE_REFERENCE",sameEventVerified:false});
    }
  }
  return links.sort((a,b)=>a.fromId.localeCompare(b.fromId)||a.toId.localeCompare(b.toId)||a.referenceUrl.localeCompare(b.referenceUrl));
}

export type EyeEventChangeField="title"|"category"|"observedAt"|"latitude"|"longitude"|"magnitude"|"sourceUrl"|"usgsReferences"|"providerUpdatedAt"|"providerClosedAt";
type ChangeValue=string|number|null|string[];
export type EyeEventRevision={
  eventId:string;source:WorldEvent["source"];previousAvailableAt:number;availableAt:number;
  kind:"OBSERVATION_CHANGED"|"PROVIDER_METADATA_CHANGED";
  changes:{field:EyeEventChangeField;before:ChangeValue;after:ChangeValue}[];
  correctionVerified:false;retractionVerified:false;
};
const revisionFields:readonly EyeEventChangeField[]=["title","category","observedAt","latitude","longitude","magnitude","sourceUrl","usgsReferences","providerUpdatedAt","providerClosedAt"];
function revisionValue(e:WorldEvent,field:EyeEventChangeField):ChangeValue{
  return field==="usgsReferences"?[...new Set(e.usgsReferences??[])].sort():e[field]??null;
}
/** Compare adjacent admitted versions only. Provider update/closure clocks
 * are metadata, not evidence of a correction or withdrawal. */
export function eyeEventRevisions(history:readonly EyeEventHistory[],asOf:number):EyeEventRevision[]|null{
  if(!stamp(asOf))return null;
  const ids=new Set<string>(),result:EyeEventRevision[]=[];
  for(const h of history){
    if(ids.has(h.id))return null;
    ids.add(h.id);
    const versions=h.versions.filter(v=>v.availableAt<=asOf).sort((a,b)=>a.availableAt-b.availableAt);
    let previous:EyeEventVersion|undefined;
    for(const v of versions){
      if(!stamp(v.availableAt)||v.event.id!==h.id||!valid(v.event,v.availableAt)||
         (previous&&(previous.availableAt>=v.availableAt||previous.event.source!==v.event.source)))return null;
      if(previous){
        const changes:EyeEventRevision["changes"]=[];
        for(const field of revisionFields){
          const before=revisionValue(previous.event,field),after=revisionValue(v.event,field);
          if(JSON.stringify(before)!==JSON.stringify(after))changes.push({field,before,after});
        }
        if(changes.length)result.push({
          eventId:h.id,source:v.event.source,previousAvailableAt:previous.availableAt,availableAt:v.availableAt,
          kind:changes.every(x=>x.field==="providerUpdatedAt"||x.field==="providerClosedAt")?"PROVIDER_METADATA_CHANGED":"OBSERVATION_CHANGED",
          changes,correctionVerified:false,retractionVerified:false
        });
      }
      previous=v;
    }
  }
  return result.sort((a,b)=>a.availableAt-b.availableAt||a.eventId.localeCompare(b.eventId));
}
