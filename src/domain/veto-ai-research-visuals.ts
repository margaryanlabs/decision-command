/** Display-only projections of server evidence; never produce forecasts. */
type Row=Record<string,unknown>;
const record=(v:unknown):Row|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:null;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const nonnegative=(v:unknown):v is number=>finite(v)&&v>=0;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const stamp=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000&&v%3600000===0;
const positive=(v:unknown):v is number=>finite(v)&&v>0&&v<=1e12;
const directions=["UP","DOWN","FLAT"] as const;
export type Direction=typeof directions[number];
export type Level={operator:">"|"<";price:number};
const same=(a:Row,b:Row)=>a["evidence_id"]===b["evidence_id"]&&a["artifact_id"]===b["artifact_id"]&&a["observed_ms"]===b["observed_ms"]&&a["available_ms"]===b["available_ms"]&&a["state"]===b["state"]&&
 ["instrument","venue","market_type","timeframe","quote"].every(k=>record(a["context"])?.[k]===record(b["context"])?.[k]);
function common(p:Row|null,asset:string):p is Row{
 const c=record(p?.["context"]),obs=p?.["observed_ms"],available=p?.["available_ms"];
 return !!p&&!!c&&c["instrument"]===asset&&c["venue"]==="binance_us"&&c["market_type"]==="spot"&&c["timeframe"]==="1h"&&c["quote"]==="USDT"&&
 (p["state"]==="OBSERVED"||p["state"]==="HISTORICAL_STALE")&&hash(p["evidence_id"])&&hash(p["artifact_id"])&&stamp(obs)&&finite(available)&&Number.isSafeInteger(available)&&available>=obs&&available<=4102444800000;
}
export type Regime={trend:string;structure:string;volatilityState:string;current:number;previous:number;efficiency:number};
export function readRegime(payload:unknown,asset:string):Regime|null{
 const p=record(payload);
 if(!common(p,asset)||p["decision"]!=="WAIT")return null;
 const r=record(p["market_regime"]),f=record(p["facts"]);
 if(!r||!f||r["version"]!=="closed-bar-regime-v1"||r["evidence_id"]!==p["evidence_id"]||r["observed_ms"]!==p["observed_ms"]||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||r["liquidity_status"]!=="NOT_MEASURED")return null;
 const trend=r["trend"],structure=r["structure"],volatilityState=r["volatility_state"],current=r["current_hourly_vol_pct"],previous=r["previous_hourly_vol_pct"],efficiency=r["efficiency_24h"],ratio=r["volatility_ratio"];
 if(typeof trend!=="string"||!["FLAT","TREND_UP","TREND_DOWN","RANGE_LIKE","MIXED"].includes(trend)||typeof structure!=="string"||
 !["HIGHER_HIGH_HIGHER_LOW","LOWER_HIGH_LOWER_LOW","INSIDE_OR_EQUAL","OUTSIDE","MIXED"].includes(structure)||typeof volatilityState!=="string"||
 !nonnegative(current)||!nonnegative(previous)||!nonnegative(efficiency)||efficiency>1||!nonnegative(f["realized_hourly_log_volatility_24h_pct"])||
 Math.abs(current-f["realized_hourly_log_volatility_24h_pct"])>1e-9*Math.max(1,current))return null;
 const expected=previous<=1e-12?"BASELINE_ZERO":current/previous>=1.5?"EXPANDING":current/previous<=2/3?"CONTRACTING":"COMPARABLE";
 if(volatilityState!==expected||(previous<=1e-12?ratio!==null:!nonnegative(ratio)||Math.abs(ratio-current/previous)>1e-9*Math.max(1,current/previous)))return null;
 return {trend,structure,volatilityState,current,previous,efficiency};
}
function rule(raw:unknown,op:">"|"<",price:number):Level|null{
 const r=record(raw);return r&&r["metric"]==="closed_price"&&r["operator"]===op&&r["threshold"]===price?{operator:op,price}:null;
}
export type Scenario={direction:Direction;confirmation:Level|null;invalidation:Level|null;alternatives:{direction:"UP"|"DOWN";level:Level}[];expiresMs:number;low:number;high:number};
export function readScenario(payload:unknown,market:unknown,asset:string):Scenario|null{
 const p=record(payload),m=record(market);
 if(!common(p,asset)||p["decision"]!=="WAIT"||p["risk_authority"]!==false)return null;
 const a=record(p["assessment"]),h=record(p["hypothesis"]),range=record(a?.["range_condition"]);
 if(!a||!h||!range||a["version"]!=="research-challenge-v1"||a["evidence_id"]!==p["evidence_id"]||a["decision"]!=="WAIT"||
 a["grants_execution_authority"]!==false||a["risk_firewall_status"]!=="NOT_EVALUATED"||a["probability"]!==null||a["expected_value"]!==null||h["status"]!=="UNPROVEN"||h["kind"]!=="DIRECTIONAL_CONTINUATION")return null;
 const direction=h["direction"],low=range["low"],high=range["high"],expiresMs=h["expires_ms"],observed=p["observed_ms"];
 if(direction!=="UP"&&direction!=="DOWN"&&direction!=="FLAT"||a["primary_direction"]!==direction||!positive(low)||!positive(high)||low>high||range["inclusive"]!==true||
 !stamp(observed)||!stamp(expiresMs)||expiresMs!==observed+24*3600000)return null;
 if(m){const f=record(m["facts"]);if(!common(m,asset)||!same(p,m)||!f||f["range_low_24h"]!==low||f["range_high_24h"]!==high||!positive(f["close"])||f["close"]<low||f["close"]>high||!finite(f["return_24h_pct"])||
 (f["return_24h_pct"]>0?"UP":f["return_24h_pct"]<0?"DOWN":"FLAT")!==direction)return null;}
 const confirmation=direction==="UP"?rule(h["confirmation"],">",high):direction==="DOWN"?rule(h["confirmation"],"<",low):null;
 const invalidation=direction==="UP"?rule(h["invalidation"],"<",low):direction==="DOWN"?rule(h["invalidation"],">",high):null;
 if(direction==="FLAT"?(h["confirmation"]!==null||h["invalidation"]!==null):!confirmation||!invalidation)return null;
 const alternatives:Scenario["alternatives"]=[],rows=a["alternatives"];
 if(!Array.isArray(rows)||rows.length!==(direction==="FLAT"?2:1))return null;
 for(const raw of rows){const r=record(raw),d=r?.["direction"];if(!r||r["status"]!=="UNPROVEN"||(d!=="UP"&&d!=="DOWN")||d===direction||alternatives.some(x=>x.direction===d))return null;
 const level=d==="UP"?rule(r["condition"],">",high):rule(r["condition"],"<",low);if(!level)return null;alternatives.push({direction:d,level});}
 return {direction,confirmation,invalidation,alternatives,expiresMs,low,high};
}

const REASONING_MISSING=["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"] as const;
type Conflict="FOUR_HOUR_VS_DAILY"|"HOURLY_VS_DAILY"|"REGIME_VS_DAILY";
type Conclusion="DIRECTION_CONFLICT"|"NO_DIRECTION"|"DIRECTIONAL_OBSERVATION_ONLY";
const isDirection=(d:unknown):d is Direction=>d==="UP"||d==="DOWN"||d==="FLAT";
const sameArray=(actual:unknown,expected:readonly string[])=>Array.isArray(actual)&&actual.length===expected.length&&expected.every((x,i)=>actual[i]===x);
export type ReasoningView={hourly:Direction;fourHour:Direction;daily:Direction;conflicts:Conflict[];conclusion:Conclusion;missing:readonly string[];historical:boolean;observedMs:number};
export function readReasoning(payload:unknown,market:unknown,asset:string):ReasoningView|null{
 const p=record(payload),m=record(market);
 if(!common(p,asset)||p["decision"]!=="WAIT"||p["risk_authority"]!==false)return null;
 const r=record(p["reasoning"]),f=record(r?.["facts"]),scope=record(r?.["scope"]),h=record(p["hypothesis"]);
 if(!r||!f||!scope||!h||r["version"]!=="financial-reasoning-v1"||r["evidence_id"]!==p["evidence_id"]||
 r["observed_ms"]!==p["observed_ms"]||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||
 r["independent_directional_sources"]!==1||r["evidence_sufficiency"]!=="DESCRIPTIVE_ONLY"||r["probability"]!==null||r["expected_value"]!==null||
 !sameArray(r["missing"],REASONING_MISSING)||!sameArray(r["alternative_scenarios"],["UP_FIRST","DOWN_FIRST","NO_EXIT"]))return null;
 const context=record(p["context"]);
 if(!context||Object.keys(scope).length!==5||!["instrument","venue","market_type","timeframe","quote"].every(k=>scope[k]===context[k]))return null;
 const obs=p["observed_ms"],asOf=r["as_of_ms"];
 if(!stamp(obs)||!finite(asOf)||!Number.isSafeInteger(asOf)||!finite(p["available_ms"])||asOf<p["available_ms"]||asOf>=obs+7200000)return null;
 const hourly=f["direction_1h"],fourHour=f["direction_4h"],daily=f["direction_24h"],regime=f["regime"];
 if(!isDirection(hourly)||!isDirection(fourHour)||!isDirection(daily)||h["direction"]!==daily||h["status"]!=="UNPROVEN"||
 (regime!==undefined&&!["TREND_UP","TREND_DOWN","RANGE_LIKE","MIXED","FLAT"].includes(String(regime))))return null;
 if(m&&(m["state"]==="OBSERVED"||m["state"]==="HISTORICAL_STALE")){
  const facts=record(m["facts"]);
  if(!common(m,asset)||!same(p,m)||!facts)return null;
  const expected=[hourly,fourHour,daily];
  const keys=["return_1h_pct","last_complete_4h_return_pct","return_24h_pct"];
  if(!keys.every((k,i)=>{const v=facts[k];return finite(v)&&(v>0?"UP":v<0?"DOWN":"FLAT")===expected[i];}))return null;
  if(regime!==undefined&&readRegime(m,asset)?.trend!==regime)return null;
 }
 const conflicts:Conflict[]=[];
 if(fourHour!==daily)conflicts.push("FOUR_HOUR_VS_DAILY");
 if(hourly!==daily)conflicts.push("HOURLY_VS_DAILY");
 if((regime==="TREND_UP"&&daily==="DOWN")||(regime==="TREND_DOWN"&&daily==="UP"))conflicts.push("REGIME_VS_DAILY");
 const conclusion:Conclusion=conflicts.length?"DIRECTION_CONFLICT":daily==="FLAT"?"NO_DIRECTION":"DIRECTIONAL_OBSERVATION_ONLY";
 if(!sameArray(r["contradictions"],conflicts)||r["conclusion"]!==conclusion)return null;
 return {hourly,fourHour,daily,conflicts,conclusion,missing:REASONING_MISSING,historical:p["state"]==="HISTORICAL_STALE",observedMs:obs};
}
