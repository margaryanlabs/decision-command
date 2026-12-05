// Local boundary review, not a canonical Hypothesis Book or Sentinel watch.
// scenario is the result of the existing readScenario(challenge, market, asset).
const hour=3600000;
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const price=v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=1e12;
export function prepareLocalHypothesisDraft({market,challenge,scenario,asset,archived,direction,now}){
 const fail=reason=>({status:"BLOCKED",reason});
 if(archived!==false)return fail("ARCHIVED");
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(asset)||!["UP","DOWN"].includes(direction))return fail("SCOPE");
 const valid=p=>p?.state==="OBSERVED"&&p.decision==="WAIT"&&p.context?.instrument===asset&&p.context?.venue==="binance_us"&&p.context?.market_type==="spot"&&p.context?.quote==="USDT"&&p.context?.timeframe==="1h"&&hash(p.evidence_id)&&hash(p.artifact_id)&&stamp(p.observed_ms)&&p.observed_ms%hour===0&&stamp(p.available_ms)&&p.available_ms>=p.observed_ms;
 if(!valid(market)||!valid(challenge)||challenge.risk_authority!==false||!["evidence_id","artifact_id","observed_ms","available_ms"].every(k=>market[k]===challenge[k]))return fail("EVIDENCE");
 const origin=market.observed_ms,deadline=origin+hour,expires=origin+24*hour;
 if(!stamp(now)||!stamp(expires)||now<market.available_ms||now>=deadline)return fail("ANCHOR_EXPIRED");
 const low=scenario?.low,high=scenario?.high,close=market.facts?.close;
 if(!price(low)||!price(high)||!price(close)||!(low<close&&close<high)||scenario.expiresMs!==expires||market.facts?.range_low_24h!==low||market.facts?.range_high_24h!==high||challenge.hypothesis?.direction!==scenario.direction)return fail("BOUNDARIES");
 return Object.freeze({status:"LOCAL_DRAFT_ONLY",symbol:asset,venue:"binance_us",marketType:"spot",timeframe:"1h",direction,confirmation:direction==="UP"?high:low,invalidation:direction==="UP"?low:high,evidenceId:market.evidence_id,artifactId:market.artifact_id,origin,deadline,expires,createdAt:now,canonicalBook:"UNAVAILABLE",monitoring:false,tradeAuthorized:false});
}
