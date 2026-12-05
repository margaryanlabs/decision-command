// Q048C: offline recomputation of stop path before pricing; no execution authority.
import {isDeepStrictEqual} from "node:util";
import {compareStops} from "../q044e/dynamic-stop.mjs";
import {pairedSummary} from "../q044f/execution-cost.mjs";
const decimal=/^-?\d+(?:\.\d+)?$/;
const deny=(reason,index=null)=>({state:"UNPRICED",reason,index,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
export function verifiedCostSummary(claims,rows,events){
 if(!Array.isArray(claims)||!claims.length||claims.length>1000||!Array.isArray(rows)||!rows.length||rows.length>10000||!Array.isArray(events)||!events.length||events.length>10000)return deny("INVALID_INPUT");
 for(const f of events){if(!f||typeof f.fundingRate!=="string"||!decimal.test(f.fundingRate)||typeof f.markPrice!=="string"||!decimal.test(f.markPrice))return deny("NONDECIMAL_FUNDING");}
 const recomputed=[],seen=new Set();
 for(let i=0;i<claims.length;i++){
  const c=claims[i];if(!c||!Number.isSafeInteger(c.cutoff)||seen.has(c.cutoff)||!["LONG","SHORT"].includes(c.side))return deny("INVALID_CLAIM",i);
  seen.add(c.cutoff);
  const actual=compareStops(rows,c.cutoff,c.side);
  if(actual.state!=="RESEARCH")return deny("RECOMPUTATION_UNAVAILABLE",i);
  if(!isDeepStrictEqual(c,actual))return deny("STOP_PATH_RECOMPUTATION_MISMATCH",i);
  recomputed.push(actual);
 }
 return {...pairedSummary(recomputed,rows,events),pathRecomputed:true,sourceAuthenticated:false,actualFills:false};
}
