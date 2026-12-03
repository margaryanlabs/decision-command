import "@tanstack/react-start/server-only";
import type {CurrentScope} from "../domain/veto-financial-dispatch";

// Private dispatch; caller must enforce verified operator, feature flags and source rights.
// Source adapters retain their own source-specific admission checks.
export async function readCurrentFinancialResearch(scope:CurrentScope){
 const {task,symbol,instrumentId}=scope;
 if(task==="TREASURY_CURVE"){
  if(symbol!==null||instrumentId!==null)return null;
  const {treasuryV3CurrentContext}=await import("./veto-us-treasury-rates.server");
  return treasuryV3CurrentContext();
 }
 if(!symbol||!instrumentId)return null;
 if(task==="FX_RESEARCH"){
  const {fxV3CurrentContext}=await import("./veto-global-market-data.server");
  const result=await fxV3CurrentContext(symbol);
  return result&&result.instrumentId===instrumentId?result:null;
 }
 if(task==="COMMODITY_RESEARCH"){
  if(symbol!=="WTI"&&symbol!=="BRENT"&&symbol!=="NATGAS")return null;
  const {energyV3CurrentContext}=await import("./veto-council-energy.server");
  const result=await energyV3CurrentContext(symbol);
  return result&&result.instrumentId===instrumentId?result:null;
 }
 if(task==="COMPANY_FUNDAMENTALS"||task==="EARNINGS"){
  const [{secV3CurrentContext},{projectFinancialSec}]=await Promise.all([import("./veto-invest-filings.server"),import("../domain/veto-financial-sec-research")]);
  return projectFinancialSec(task,symbol,instrumentId,await secV3CurrentContext(symbol,task==="EARNINGS"),Date.now());
 }
 return null;
}
