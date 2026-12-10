/** Read-only projection of the managed Futures ledger RPC.
 * This is an owner-wide, bounded history, not an account snapshot or admission gate.
 */
import type {HelixBotId} from "./veto-helix-catalog.ts";
const strategies=new Set(["VELOCITY","RANGE_BREAK","MEAN_RETURN","GUARDED_FUSION","HELIX"]);
const states=new Set(["QUEUED","CLAIMED","CHECKED","BLOCKED","DISPATCHING","UNKNOWN","ACKNOWLEDGED","OPEN","PARTIAL","FILLED","PARTIAL_CANCELLED","CANCELLED","REJECTED"]);
const pending=new Set(["QUEUED","CLAIMED","CHECKED","DISPATCHING","UNKNOWN","ACKNOWLEDGED","OPEN","PARTIAL"]);
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const decimal=(v:unknown):v is string=>typeof v==="string"&&/^-?\d{1,32}(?:\.\d{1,18})?$/.test(v);
const time=(v:unknown):v is string=>typeof v==="string"&&v.length<=64&&Number.isFinite(Date.parse(v));
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export type ManagedFuturesEvidence={id:string;accountId:string;strategy:HelixBotId;instrument:string;action:string;side:string;state:string;filled:string;orderId:string|null;realizedPnl:string|null;fees:Record<string,string>|null;updatedAt:string;fillVerifiedAt:string|null};
export function parseManagedFuturesEvidence(raw:unknown):ManagedFuturesEvidence[]|null{
 if(!Array.isArray(raw)||raw.length>100)return null;
 const result:ManagedFuturesEvidence[]=[],seen=new Set<string>();
 for(const r of raw){
  if(!obj(r)||!uuid(r["id"])||seen.has(r["id"])||!uuid(r["accountId"])||typeof r["strategy"]!=="string"||!strategies.has(r["strategy"])||
   typeof r["instrument"]!=="string"||!/^[A-Z0-9]{2,14}USDT$/.test(r["instrument"])||
   typeof r["action"]!=="string"||!r["action"]||r["action"].length>40||
   typeof r["side"]!=="string"||!r["side"]||r["side"].length>12||
   typeof r["state"]!=="string"||!states.has(r["state"])||!decimal(r["filled"])||r["filled"].startsWith("-")||
   !(r["orderId"]===null||(typeof r["orderId"]==="string"&&r["orderId"].length>0&&r["orderId"].length<=128))||
   !time(r["updatedAt"])||!(r["fillVerifiedAt"]===null||time(r["fillVerifiedAt"]))||
   !(r["realizedPnl"]===null||decimal(r["realizedPnl"])))return null;
  let fees:Record<string,string>|null=null;
  if(r["fees"]!==null){
   if(!obj(r["fees"])||Object.keys(r["fees"]).length>64)return null;
   fees={};
   for(const [asset,value] of Object.entries(r["fees"])){
    if(!/^[A-Z0-9]{1,16}$/.test(asset)||!decimal(value))return null;
    fees[asset]=value;
   }
  }
  const hasFill=Number(r["filled"])>0;
  if((r["state"]==="FILLED"||r["state"]==="PARTIAL"||r["state"]==="PARTIAL_CANCELLED")&&!hasFill)return null;
  if(r["fillVerifiedAt"]===null&&(r["realizedPnl"]!==null||fees!==null))return null;
  if(r["fillVerifiedAt"]!==null&&(!hasFill||r["realizedPnl"]===null||fees===null||!Object.keys(fees).length))return null;
  seen.add(r["id"]);
  result.push({id:r["id"],accountId:r["accountId"],strategy:r["strategy"] as HelixBotId,instrument:r["instrument"],action:r["action"],side:r["side"],state:r["state"],filled:r["filled"],orderId:r["orderId"],realizedPnl:r["realizedPnl"],fees,updatedAt:r["updatedAt"],fillVerifiedAt:r["fillVerifiedAt"]});
 }
 return result;
}
export function managedFuturesEvidenceState(row:ManagedFuturesEvidence):"RECONCILE"|"IN_PROGRESS"|"FILL_UNVERIFIED"|"FILL_RECEIPT"|"TERMINAL_NO_FILL"{
 if(row.state==="UNKNOWN"||row.state==="DISPATCHING")return "RECONCILE";
 if(pending.has(row.state))return "IN_PROGRESS";
 if(Number(row.filled)>0)return row.fillVerifiedAt===null?"FILL_UNVERIFIED":"FILL_RECEIPT";
 return "TERMINAL_NO_FILL";
}
