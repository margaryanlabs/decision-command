import "@tanstack/react-start/server-only";
import {fetchCandles} from "../data/market/market-intelligence.ts";
import {
 evaluateV175ServerPricePath,
 type V175FollowupReadout,type V175ServerAnchor,
} from "../domain/veto-charts-v175-server-price-path.ts";
import {verifyV175OwnerProspectiveAnchor} from "./veto-charts-v175-anchor.server.ts";
import {appendV176ServerMarks} from "./veto-charts-v176-memory.server.ts";
import type {V176MemoryAck} from "../domain/veto-charts-v176-memory-contract.ts";

/**
 * Real source: existing Hyperliquid 4h server parser, not client OHLCV.
 * No account database, Paper bot, exchange order or scheduled worker.
 *
 * This is an owner-triggered verification, not automatic continuous
 * collection or an append-only outcome ledger. Results are ephemeral.
 */
export type V175FollowupResponse=
  |{status:"DISABLED"|"INVALID_ANCHOR"|"RATE_LIMITED"|"SOURCE_UNAVAILABLE"}
  |{status:"WITHHELD"|"AWAITING"|"PARTIAL"|"COMPLETE";view:V175FollowupReadout;
    memoryCapture:V176MemoryAck|null};
const MAX_RATE_KEYS=256;
const OWNER_COOLDOWN_MS=60_000;
const nextAllowed=new Map<string,number>();
const permit=(id:string,now:number):boolean=>{
 for(const [owner,expires] of nextAllowed){
  if(expires<=now)nextAllowed.delete(owner);
 }
 if((nextAllowed.get(id)??0)>now)return false;
 if(nextAllowed.size>=MAX_RATE_KEYS)return false;
 nextAllowed.set(id,now+OWNER_COOLDOWN_MS);
 return true;
};

export async function readV175OwnerServerFollowup(
 ownerId:string,rawAnchor:unknown,
):Promise<V175FollowupResponse>{
 // This flag is SERVER SIDE ONLY, default off. Do not enable on static
 // production; use an isolated SSR QA deployment with source rights.
 if(process.env["VETO_CHARTS_V175_FOLLOWUP_ENABLED"]!=="true")
  return {status:"DISABLED"};
 const at=Date.now();
 if(!verifyV175OwnerProspectiveAnchor(rawAnchor,ownerId,at))
  return {status:"INVALID_ANCHOR"};
 const anchor=rawAnchor as V175ServerAnchor;
 if(!permit(ownerId,at))return {status:"RATE_LIMITED"};
 const coin=anchor.instrumentId.endsWith(":BTC")?"BTC":"ETH";
 try{
  const rows=await fetchCandles(coin,"4h",200,AbortSignal.timeout(12_000));
  const fetchedAtMs=Date.now();
  const view=evaluateV175ServerPricePath(anchor,rows,fetchedAtMs);
  // Only a previously prospectively registered V176 decision can receive
  // immutable follow-up marks. A saved client file alone is insufficient.
  const memoryCapture=view.status==="WITHHELD"
    ?null:await appendV176ServerMarks(ownerId,anchor,view);
  return {status:view.status,view,memoryCapture};
 }catch{
  return {status:"SOURCE_UNAVAILABLE"};
 }
}
