import {createHash} from "node:crypto";
import {createEyeEventCaptureBuffer} from "./eye-event-capture.server.ts";
import type {WorldEventsSnapshot} from "./world-event-sources.ts";

const SLOT_MS=15*60_000;
const MAX_BYTES=128*1024;
const stamp=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>0;
export type EyeWorldArchiveRecord={
  schema:"veto-eye/world-archive/v1";
  capturedAt:number;
  slot:number;
  status:"ACCEPTED"|"REJECTED";
  payload:string|null;
  digest:string;
};
const digest=(at:number,slot:number,status:string,payload:string|null)=>
  createHash("sha256").update(JSON.stringify(["veto-eye/world-archive/v1",at,slot,status,payload]),"utf8").digest("hex");

/** Prepare only trusted server attempts. No database write, public endpoint,
 * scheduled collection, inferred event time or market impact. Failed attempts
 * retain only timing and status, never rejected provider content. */
export function encodeEyeWorldArchiveRecord(snapshot:WorldEventsSnapshot,at:number):EyeWorldArchiveRecord|null{
  if(!stamp(at))return null;
  const slot=Math.floor(at/SLOT_MS);
  let payload:string|null=null;
  try{
    if(createEyeEventCaptureBuffer(1).record(snapshot,at)){
      const candidate=JSON.stringify(snapshot);
      if(Buffer.byteLength(candidate,"utf8")<=MAX_BYTES)payload=candidate;
    }
  }catch{/* Invalid provider content is never persisted. */}
  const status=payload===null?"REJECTED":"ACCEPTED";
  return {schema:"veto-eye/world-archive/v1",capturedAt:at,slot,status,payload,digest:digest(at,slot,status,payload)};
}
/** A database row remains untrusted. Revalidate structure, byte limit,
 * integrity and original point-in-time capture on every read. A checksum
 * detects corruption, not a malicious writer who can recompute the hash. */
export function decodeEyeWorldArchiveRecord(raw:unknown,asOf:number):{record:EyeWorldArchiveRecord;snapshot:WorldEventsSnapshot|null}|null{
  if(!stamp(asOf)||!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const x=raw as Partial<EyeWorldArchiveRecord>;
  if(x.schema!=="veto-eye/world-archive/v1"||!stamp(x.capturedAt)||x.capturedAt>asOf||
    x.slot!==Math.floor(x.capturedAt/SLOT_MS)||typeof x.digest!=="string"||!(/^[a-f0-9]{64}$/).test(x.digest)||
    (x.status!=="ACCEPTED"&&x.status!=="REJECTED")||
    (x.status==="REJECTED"?x.payload!==null:typeof x.payload!=="string"||Buffer.byteLength(x.payload,"utf8")>MAX_BYTES))return null;
  if(digest(x.capturedAt,x.slot,x.status,x.payload??null)!==x.digest)return null;
  const record:EyeWorldArchiveRecord={schema:x.schema,capturedAt:x.capturedAt,slot:x.slot,status:x.status,payload:x.payload??null,digest:x.digest};
  if(record.status==="REJECTED")return {record,snapshot:null};
  try{
    const snapshot:WorldEventsSnapshot=JSON.parse(record.payload!);
    if(!createEyeEventCaptureBuffer(1).record(snapshot,record.capturedAt))return null;
    return {record,snapshot};
  }catch{return null;}
}
