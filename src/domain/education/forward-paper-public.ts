/**
 * Strict public contract for the optional 24/7 VETO Research Forward PAPER plane.
 * A missing RPC or unapproved publication never turns into invented demo stats.
 */
import {parseForwardEvidence,type ForwardEvidence} from "./forward-paper-evidence.ts";
export const FORWARD_SOURCE="UNVERIFIED_CANONICAL_FEATURE" as const;
export const FORWARD_PUBLIC_MODELS=["sma","breakout","mean-reversion","buy-hold","cash"] as const;
export type ForwardPublicModelName=typeof FORWARD_PUBLIC_MODELS[number];
export type ForwardEquityPoint={time:string;equityUsd:number;drawdownPct:number;exposureUsd:number};
export type ForwardPublicModel={
  strategy:ForwardPublicModelName;cashUsd:number;quantity:number;
  costBasisUsd:number;feesUsd:number;realizedPnlUsd:number;
  halted:boolean;equityCurve:ForwardEquityPoint[];
};
export type ForwardPublicSnapshot={
  schemaVersion:1;researchAuthority:"NOT_VALIDATED";tradingEnabled:false;
  dataAuthenticity:typeof FORWARD_SOURCE;
  protocol:"veto-research-forward-v1";runKey:string;
  status:"ACTIVE"|"HALTED";symbol:"BTC"|"ETH"|"SOL";
  sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED";
  startingEquityUsd:number;feeBps:number;slippageBps:number;
  maxDrawdownLimitPct:number;observationCount:number;
  precommittedAt:string;lastMarketTs:string;lastReceivedAt:string;
  models:ForwardPublicModel[];
  evidence:ForwardEvidence;
};
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const obj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const time=(s:unknown):s is string=>typeof s==="string"&&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s)&&Number.isFinite(Date.parse(s));
const money=(v:unknown,max=1e15):v is number=>finite(v)&&v>=0&&v<=max;
function normalizeNumber(n:unknown):number{
  // PostgreSQL numeric values returned via PostgREST JSON are numeric, not strings.
  if(!finite(n))throw new Error("NON_NUMERIC_FORWARD_METRIC");
  return n;
}
export function parseForwardPublicSnapshot(value:unknown):ForwardPublicSnapshot {
  if(!obj(value)||value["schemaVersion"]!==1||value["researchAuthority"]!=="NOT_VALIDATED"||
    value["tradingEnabled"]!==false||value["dataAuthenticity"]!==FORWARD_SOURCE||
    value["protocol"]!=="veto-research-forward-v1"||
    typeof value["runKey"]!=="string"||value["runKey"].length>100||
    !["ACTIVE","HALTED"].includes(String(value["status"]))||
    !["BTC","ETH","SOL"].includes(String(value["symbol"]))||
    value["sourceClass"]!=="VETO_FEATURE_SNAPSHOTS_UNVERIFIED"||
    !money(value["startingEquityUsd"],1e6)||value["startingEquityUsd"]<100||
    !money(value["feeBps"],200)||!money(value["slippageBps"],200)||
    !money(value["maxDrawdownLimitPct"],100)||value["maxDrawdownLimitPct"]<1||
    !Number.isSafeInteger(value["observationCount"])||Number(value["observationCount"])<1||
    !time(value["precommittedAt"])||!time(value["lastMarketTs"])||!time(value["lastReceivedAt"])||
    !Array.isArray(value["models"])||value["models"].length!==5)
    throw new Error("INVALID_PUBLIC_FORWARD_PROTOCOL");
  const names=new Set<string>();
  const models:ForwardPublicModel[]=value["models"].map(v=>{
    if(!obj(v)||!FORWARD_PUBLIC_MODELS.includes(v["strategy"] as ForwardPublicModelName)||
       names.has(v["strategy"] as string)||!money(v["cashUsd"])||
       !money(v["quantity"])||!money(v["costBasisUsd"])||!money(v["feesUsd"])||
       !finite(v["realizedPnlUsd"])||v["halted"]!==true&&v["halted"]!==false||
       !Array.isArray(v["equityCurve"])||v["equityCurve"].length>120)
      throw new Error("INVALID_FORWARD_MODEL");
    names.add(v["strategy"] as string);
    let previous=-Infinity;
    const curve=v["equityCurve"].map(p=>{
      if(!obj(p)||!time(p["time"])||!money(p["equityUsd"])||
        !money(p["drawdownPct"],100)||!money(p["exposureUsd"]))
        throw new Error("INVALID_FORWARD_OBSERVATION");
      const at=Date.parse(p["time"]);
      if(at<=previous||at>Date.parse(value["lastMarketTs"] as string))
        throw new Error("NON_MONOTONIC_FORWARD_HISTORY");
      previous=at;
      return {time:p["time"],equityUsd:normalizeNumber(p["equityUsd"]),
        drawdownPct:normalizeNumber(p["drawdownPct"]),
        exposureUsd:normalizeNumber(p["exposureUsd"])};
    });
    return {
      strategy:v["strategy"] as ForwardPublicModelName,
      cashUsd:normalizeNumber(v["cashUsd"]),quantity:normalizeNumber(v["quantity"]),
      costBasisUsd:normalizeNumber(v["costBasisUsd"]),feesUsd:normalizeNumber(v["feesUsd"]),
      realizedPnlUsd:normalizeNumber(v["realizedPnlUsd"]),halted:v["halted"],
      equityCurve:curve,
    };
  });
  if(names.size!==5||models.some(m=>m.equityCurve.length<1||
    m.equityCurve.at(-1)!.time!==value["lastMarketTs"])||
    models.some(m=>m.equityCurve.length!==models[0]!.equityCurve.length))
    throw new Error("INCOMPLETE_FORWARD_PUBLIC_SAMPLE");
  for(let i=0;i<models[0]!.equityCurve.length;i++){
    if(models.some(m=>m.equityCurve[i]!.time!==models[0]!.equityCurve[i]!.time))
      throw new Error("ASYNC_FORWARD_MODELS");
  }
  if(Date.parse(value["lastMarketTs"] as string)<Date.parse(value["precommittedAt"] as string))
    throw new Error("FORWARD_PREDATES_REGISTRATION");
  const evidence=parseForwardEvidence(value,{
    lastMarketTs:value["lastMarketTs"] as string,
    precommittedAt:value["precommittedAt"] as string,
    observationCount:value["observationCount"] as number,
    models,
  });
  return {...value,models,evidence} as ForwardPublicSnapshot;
}
export function forwardSampleFreshness(lastMarketTs:string,nowMillis:number=Date.now()){
  if(!time(lastMarketTs)||!finite(nowMillis))return {fresh:false,ageSeconds:null};
  const ageSeconds=(nowMillis-Date.parse(lastMarketTs))/1000;
  return {fresh:ageSeconds>=-5&&ageSeconds<=180,ageSeconds};
}
