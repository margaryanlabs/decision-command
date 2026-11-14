/**
 * VETO Charts V176 — server-only, Charts-Supabase-only Decision Memory I/O.
 *
 * No browser secret, no institutional Supabase, no payment/worker client,
 * no client-supplied source bars. This code is DORMANT until an approved
 * Charts-only database migration and explicit server QA env flags exist.
 *
 * The HMAC owner check happens before any insert. New V176 tables
 * grant NO direct anon/authenticated access; only the Charts SSR service
 * role accesses them, with a mandatory exact authenticated-owner filter.
 * No UPDATE, DELETE, retroactive outcome overwrite or Paper matching.
 */
import "@tanstack/react-start/server-only";
import {createHash} from "node:crypto";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {vetoChartsOwnerStorageConfig,VETO_CHARTS_AUTH_ORIGIN} from
 "./veto-charts-auth.server.ts";
import {verifyV175OwnerProspectiveAnchor} from
 "./veto-charts-v175-anchor.server.ts";
import {
 makeV176Ack,projectV176DecisionInsert,projectV176ClosedMarks,
 planV176MarkAppend,type V176MemoryAck,type V176MarkInsert,
} from "../domain/veto-charts-v176-memory-contract.ts";
import type {V175FollowupReadout,V175ServerAnchor} from
 "../domain/veto-charts-v175-server-price-path.ts";
import {validateV176LeasedDue} from
 "../domain/veto-charts-v176-lease-protocol.ts";

const DECISIONS="veto_chart_memory_decisions_v176";
const MARKS="veto_chart_memory_marks_v176";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sha=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");

export const v176MemoryWriteEnabled=()=>process.env[
 "VETO_CHARTS_V176_MEMORY_WRITE_ENABLED"]==="true"&&
 process.env["VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED"]==="true";
export const v176MemoryReadEnabled=()=>process.env[
 "VETO_CHARTS_V176_MEMORY_READ_ENABLED"]==="true"&&
 process.env["VETO_CHARTS_V176_MEMORY_SCHEMA_APPROVED"]==="true";

/** Keep credential use inside this server-only module; do not borrow billing. */
function chartsDb():SupabaseClient|null{
 const config=vetoChartsOwnerStorageConfig();
 if(!config||config.url!==VETO_CHARTS_AUTH_ORIGIN)return null;
 return createClient(config.url,config.secret,{
   auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{headers:{"X-Client-Info":"veto-charts-v176-owner-memory"}},
 });
}

/** JSONB object key order is not stable across PostgREST. Match the original
 * server signature+anchor ID, not an untrusted browser claim or raw string. */
const sameAnchor=(ownerId:string,stored:unknown,
 expected:V175ServerAnchor):boolean=>{
 if(!verifyV175OwnerProspectiveAnchor(stored,ownerId))return false;
 if(!stored||typeof stored!=="object"||Array.isArray(stored))return false;
 const p=stored as Record<string,unknown>;
 return p["anchorId"]===expected.anchorId&&
   p["signature"]===expected.signature&&
   p["ownerTag"]===expected.ownerTag&&
   p["sourceSha256"]===expected.sourceSha256&&
   p["protocolsSha256"]===expected.protocolsSha256&&
   p["referenceClose"]===expected.referenceClose&&
   p["issuedAtMs"]===expected.issuedAtMs&&
   p["adaptiveTrendStatus"]===expected.adaptiveTrendStatus&&
   p["adaptiveTrendReason"]===expected.adaptiveTrendReason&&
   p["confirmedBreakoutStatus"]===expected.confirmedBreakoutStatus&&
   p["confirmedBreakoutReason"]===expected.confirmedBreakoutReason;
};
const readDecision=async(
 client:SupabaseClient,owner:string,anchorId:string,
)=>{
 const {data,error}=await client.from(DECISIONS)
   .select("anchor_id,signed_anchor")
   .eq("owner_user_id",owner).eq("anchor_id",anchorId)
   .maybeSingle();
 return {data,error};
};

/** Called by V172 server only, immediately after creating a V175 anchor.
 * Any failed database ack must NOT claim a durable Decision Memory record. */
export async function registerV176ServerDecision(
 ownerId:string,rawAnchor:unknown,
):Promise<V176MemoryAck>{
 if(!v176MemoryWriteEnabled())return makeV176Ack("DISABLED");
 if(!verifyV175OwnerProspectiveAnchor(rawAnchor,ownerId))
   return makeV176Ack("INVALID_SOURCE");
 const anchor=rawAnchor as V175ServerAnchor;
 // Prospective means first recorded at decision time. The unexpired V175
 // HMAC can be used later to fetch observations, but MUST NOT become a
 // retroactively selected newly recorded decision 14 days after issuance.
 const issueSkewMs=Math.abs(Date.now()-anchor.issuedAtMs);
 if(!Number.isFinite(issueSkewMs)||issueSkewMs>120_000)
   return makeV176Ack("INVALID_SOURCE");
 const row=projectV176DecisionInsert(ownerId,anchor);
 if(!row)return makeV176Ack("INVALID_SOURCE");
 const client=chartsDb();
 if(!client)return makeV176Ack("UNAVAILABLE");
 try{
  const existing=await readDecision(client,ownerId,anchor.anchorId);
  if(existing.error)return makeV176Ack("UNAVAILABLE");
  if(existing.data)
   return sameAnchor(ownerId,existing.data.signed_anchor,anchor)
     ?makeV176Ack("ALREADY_RECORDED",anchor.anchorId,0,true)
     :makeV176Ack("CONFLICT");
  const insert=await client.from(DECISIONS).insert(row);
  if(!insert.error)
   return makeV176Ack("RECORDED",anchor.anchorId,0,true);
  // Concurrent SSR replica may have inserted first; never overwrite.
  const raced=await readDecision(client,ownerId,anchor.anchorId);
  if(raced.error)return makeV176Ack("UNAVAILABLE");
  if(raced.data)
   return sameAnchor(ownerId,raced.data.signed_anchor,anchor)
     ?makeV176Ack("ALREADY_RECORDED",anchor.anchorId,0,true)
     :makeV176Ack("CONFLICT");
  return makeV176Ack("UNAVAILABLE");
 }catch{return makeV176Ack("UNAVAILABLE");}
}

/** Server-derived mark fingerprint; the exchange has NOT signed this hash.
 * The exact same result on a re-fetch is idempotent; a disagreement never
 * rewrites older evidence. */
const markRow=(ownerId:string,anchor:V175ServerAnchor,view:V175FollowupReadout,
 mark:V175FollowupReadout["marks"][number],
 leaseToken:string|null):V176MarkInsert=>{
 const record={
   owner_user_id:ownerId,
   anchor_id:anchor.anchorId,
   subsequent_closed_bars:mark.subsequentClosedBars,
   source_closed_at_ms:mark.closedAtMs,
   source_close:mark.close,
   price_move_pct:mark.priceMovePct,
   source_fetched_at_ms:view.observedAtMs,
   source_provenance:"CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED" as const,
   collection_mode:view.collectionMode,
   lease_token:leaseToken,
 };
 // Arrival time may differ between confirmations. The observation fingerprint
 // is therefore based on the immutable price/time/source identity only.
 const mark_sha256=sha(JSON.stringify({
   owner:record.owner_user_id,anchor:record.anchor_id,
   n:record.subsequent_closed_bars,t:record.source_closed_at_ms,
   close:record.source_close,move:record.price_move_pct,
   source:record.source_provenance,
 }));
 return {...record,mark_sha256};
};

export async function appendV176ServerMarks(
 ownerId:string,rawAnchor:unknown,view:V175FollowupReadout,
 leaseToken?:string,
):Promise<V176MemoryAck>{
 if(!v176MemoryWriteEnabled())return makeV176Ack("DISABLED");
 if(!verifyV175OwnerProspectiveAnchor(rawAnchor,ownerId))
   return makeV176Ack("INVALID_SOURCE");
 const anchor=rawAnchor as V175ServerAnchor;
 const marks=projectV176ClosedMarks(anchor,view);
 if(!marks)return makeV176Ack("INVALID_SOURCE");
 const scheduled=view.collectionMode==="SCHEDULED_SERVER_SWEEP";
 if((scheduled&&(!leaseToken||!uuid.test(leaseToken)))||
    (!scheduled&&leaseToken!==undefined))
   return makeV176Ack("INVALID_SOURCE");
 // The DB BEFORE INSERT trigger independently verifies that a scheduled
 // token matches the current UNEXPIRED owner/anchor operational lease.
 const client=chartsDb();
 if(!client)return makeV176Ack("UNAVAILABLE");
 try{
  // No retroactive insertion from a standalone local V175 JSON!
  // Prospective Decision must have been registered at issue time.
  const existing=await readDecision(client,ownerId,anchor.anchorId);
  if(existing.error)return makeV176Ack("UNAVAILABLE");
  if(!existing.data)return makeV176Ack("NOT_REGISTERED");
  if(!sameAnchor(ownerId,existing.data.signed_anchor,anchor))
   return makeV176Ack("CONFLICT");
  // Preflight ALL available horizons before writing any. In particular,
  // a conflicting 6h mark must not cause an earlier 1h mark to be committed
  // as a misleading partial success.
  const wanted=marks.map(item=>
   markRow(ownerId,anchor,view,item.mark,leaseToken??null));
  if(wanted.length===0)
   return makeV176Ack("ALREADY_RECORDED",anchor.anchorId,0,true);
  const readMarks=async()=>{
   return client.from(MARKS).select("subsequent_closed_bars,mark_sha256")
    .eq("owner_user_id",ownerId).eq("anchor_id",anchor.anchorId)
    .in("subsequent_closed_bars",wanted.map(r=>r.subsequent_closed_bars));
  };
  const prior=await readMarks();
  if(prior.error||!Array.isArray(prior.data))
   return makeV176Ack("UNAVAILABLE");
  const firstPlan=planV176MarkAppend(wanted,prior.data);
  if(firstPlan.state==="CONFLICT")
   return makeV176Ack("CONFLICT");
  if(firstPlan.state==="ALREADY_RECORDED")
   return makeV176Ack("ALREADY_RECORDED",anchor.anchorId,0,true);
  const missing=wanted.filter(item=>
   firstPlan.missingHorizons.includes(item.subsequent_closed_bars));
  // One transactional SQL INSERT for ALL missing horizons; a concurrent
  // primary-key conflict aborts the whole statement rather than silently
  // persisting a partial new outcome. Never mutate an older observation.
  const write=await client.from(MARKS).insert(missing);
  if(!write.error)
   return makeV176Ack("RECORDED",anchor.anchorId,missing.length,true);
  const raced=await readMarks();
  if(raced.error||!Array.isArray(raced.data))
   return makeV176Ack("UNAVAILABLE");
  const secondPlan=planV176MarkAppend(wanted,raced.data);
  if(secondPlan.state==="CONFLICT")
   return makeV176Ack("CONFLICT");
  if(secondPlan.state==="ALREADY_RECORDED")
   return makeV176Ack("ALREADY_RECORDED",anchor.anchorId,0,true);
  return makeV176Ack("UNAVAILABLE");
 }catch{return makeV176Ack("UNAVAILABLE");}
}

export type V176AttemptStatus=
 "SOURCE_WITHHELD"|"SOURCE_UNAVAILABLE"|"STORAGE_UNAVAILABLE"|
 "SAVED"|"NO_NEW_MARKS";

/** Retry evidence, not a strategy score or chart PnL.
 * If this insert fails, the sweep reports the failure; the next run may
 * encounter the same due item until storage recovers. */
export async function appendV176SweepAttempt(
 ownerId:string,rawAnchor:unknown,status:V176AttemptStatus,reason:string,
 leaseToken:string,
):Promise<boolean>{
 if(!v176MemoryWriteEnabled()||
    !verifyV175OwnerProspectiveAnchor(rawAnchor,ownerId)||
    !uuid.test(leaseToken)||
    !/^[A-Z_]{3,80}$/.test(reason))return false;
 const anchor=rawAnchor as V175ServerAnchor;
 const client=chartsDb();
 if(!client)return false;
 try{
  const previous=await readDecision(client,ownerId,anchor.anchorId);
  if(previous.error||!previous.data||
     !sameAnchor(ownerId,previous.data.signed_anchor,anchor))return false;
  const result=await client.from("veto_chart_memory_attempts_v176").insert({
    owner_user_id:ownerId,anchor_id:anchor.anchorId,status,reason,
    lease_token:leaseToken,
  });
  return !result.error;
 }catch{return false;}
}

export type V176OwnerMemoryPreview={
 kind:"VETO_CHARTS_OWNER_DECISION_HISTORY_V176";
 ownerScoped:true;
 sourceTrust:"SERVER_FETCH_NOT_EXCHANGE_ATTESTED";
 decisions:readonly Record<string,unknown>[];
 marks:readonly Record<string,unknown>[];
 paperLinkEstablished:false;
 tradePnlAvailable:false;
};
/** API queries filter by independently authenticated Charts owner.
 * The service-role DB client bypasses RLS; direct browser access stays
 * default-deny. Never describe service-role SELECT as an RLS owner check. */
export async function listV176OwnerMemory(
 ownerId:string,
):Promise<V176OwnerMemoryPreview|null>{
 if(!v176MemoryReadEnabled()||!uuid.test(ownerId))return null;
 const client=chartsDb();if(!client)return null;
 try{
  const d=await client.from(DECISIONS)
    .select("anchor_id,instrument_id,reference_closed_at_ms,reference_close,issuer_at_ms,adaptive_trend_status,adaptive_trend_reason,confirmed_breakout_status,confirmed_breakout_reason,recorded_at")
    .eq("owner_user_id",ownerId)
    .order("recorded_at",{ascending:false}).limit(20);
  if(d.error||!Array.isArray(d.data))return null;
  const ids=d.data.map(x=>x.anchor_id);
  let marks:Record<string,unknown>[]=[];
  if(ids.length){
   const r=await client.from(MARKS)
    .select("anchor_id,subsequent_closed_bars,source_closed_at_ms,source_close,price_move_pct,observed_at")
    .eq("owner_user_id",ownerId).in("anchor_id",ids)
    .order("source_closed_at_ms",{ascending:true}).limit(60);
   if(r.error||!Array.isArray(r.data))return null;
   marks=r.data;
  }
  return {
    kind:"VETO_CHARTS_OWNER_DECISION_HISTORY_V176",
    ownerScoped:true,sourceTrust:"SERVER_FETCH_NOT_EXCHANGE_ATTESTED",
    decisions:d.data,marks,paperLinkEstablished:false,
    tradePnlAvailable:false,
  };
 }catch{return null;}
}

export type V176DueOwnerRecord={
 owner_user_id:string;
 signed_anchor:V175ServerAnchor;
 lease_token:string;
 lease_expires_at_ms:number;
};
/** Only service_role may call the queue RPC after isolated QA schema review. */
export async function loadV176DueOwnerAnchors(limit=6):
 Promise<V176DueOwnerRecord[]|null>{
 if(!v176MemoryWriteEnabled())return null;
 const client=chartsDb();if(!client)return null;
 const cap=Math.min(6,Math.max(1,Math.floor(limit)));
 try{
  const {data,error}=await client.rpc("veto_chart_memory_claim_due_v176",{
   p_limit:cap,
  });
  if(error||!Array.isArray(data))return null;
  const result:V176DueOwnerRecord[]=[];
  for(const row of data){
   // Reject malformed, unleased, expired and non-HMAC owner source rows.
   // The atomic claim is issued exclusively from the Charts service-role
   // RPC, not client-supplied JSON or an arbitrary source URL.
   const claimed=validateV176LeasedDue(row,Date.now());
   if(!claimed||
     !verifyV175OwnerProspectiveAnchor(
       claimed.signed_anchor,claimed.owner_user_id))continue;
   result.push({
     owner_user_id:claimed.owner_user_id,
     signed_anchor:claimed.signed_anchor as V175ServerAnchor,
     lease_token:claimed.lease_token,
     lease_expires_at_ms:claimed.lease_expires_at_ms,
   });
  }
  return result.slice(0,cap);
 }catch{return null;}
}
