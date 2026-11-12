/**
 * Counts real server-recorded CLOSE fills for authenticated owner runs.
 * Does not count public observers, client-simulated trades, wins or snapshots.
 * This is a contextual in-app milestone, NOT an entitlement/paywall decision.
 */
type CandidateRun={
 id:unknown;
 public_observer:unknown;
 fills:unknown;
};
export function verifiedChartsForwardClosedTrades(ownerId:unknown,runs:unknown):number{
 if(typeof ownerId!=="string"||! /^[0-9a-f]{8}-[0-9a-f-]{27,}$/.test(ownerId))return 0;
 if(!Array.isArray(runs))return 0;
 const ids=new Set<string>();
 for(const entry of runs){
  if(!entry||typeof entry!=="object"||Array.isArray(entry))continue;
  const r=entry as CandidateRun;
  if(r.public_observer!==false||typeof r.id!=="string"||
   !/^[0-9a-f-]{36}$/i.test(r.id)||!Array.isArray(r.fills))continue;
  for(const entry of r.fills){
   if(!entry||typeof entry!=="object"||Array.isArray(entry))continue;
   const fill=entry as Record<string,unknown>;
   if(fill["action"]!=="CLOSE"||typeof fill["id"]!=="string"||
     !/^[0-9a-f-]{36}$/i.test(fill["id"]))continue;
   if(typeof fill["observed_at"]!=="string"||
     !Number.isFinite(Date.parse(fill["observed_at"])))continue;
   ids.add(r.id+":"+fill["id"]);
  }
 }
 return ids.size;
}
