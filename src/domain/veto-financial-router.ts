import type { FinancialContextV1 } from "./veto-financial-context";
import {isEcbReferencePair} from "./veto-multi-asset-research.ts";
import {pilotCryptoInstrument} from "./veto-crypto-research.ts";

/** Planning only: engine IDs identify existing code, not active adapters or access grants.
 * The context must come from the trusted server-side financial context projection.
 * No arbitrary tool names, external LLM, network, storage or execution.
 */
export const FINANCIAL_TASKS = ["MARKET_OVERVIEW","COMPANY_FUNDAMENTALS","EARNINGS","VALUATION","FUND_HOLDINGS","COMMODITY_RESEARCH","FX_RESEARCH","CRYPTO_RESEARCH","TREASURY_CURVE","MACRO","PORTFOLIO_RISK","CHALLENGE","MEMORY","EXECUTION"] as const;
export type FinancialTask = typeof FINANCIAL_TASKS[number];
type Engine = "MULTI_ASSET_SERIES"|"SEC_ISSUER_RESEARCH"|"CRYPTO_RESEARCH"|"FX_RESEARCH"|"COMMODITY_RESEARCH"|"FUND_RESEARCH"|"EARNINGS_RESEARCH"|"DCF"|"PORTFOLIO_PERFORMANCE"|"CONTEXTUAL_AGENT";
type Need = "EXACT_SERIES"|"SOURCE_RIGHTS"|"ECB_REFERENCE_ARCHIVE"|"TREASURY_CONTEXT_ARCHIVE"|"OFFICIAL_ENERGY_ARCHIVE"|"FUND_HOLDINGS_ARCHIVE"|"ISSUER_MAPPING"|"POINT_IN_TIME_FILINGS"|"VALUATION_ASSUMPTIONS"|"PORTFOLIO_SCOPE"|"OWNER_AUTHORIZATION"|"PORTFOLIO_VALUATIONS"|"MACRO_SCOPE"|"PILOT_SCOPE"|"ACTOR_MEMORY";
type Reason = "UNKNOWN_TASK"|"INVALID_CONTEXT"|"UNSUPPORTED_INSTRUMENT"|"UNIMPLEMENTED_ENGINE"|"DEDICATED_SCOPE_REQUIRED"|"EXECUTION_FORBIDDEN"|"ADAPTER_REQUIRED";
export type FinancialResearchPlan = {
 version:"financial-router-v1"; task:FinancialTask|null; instrumentId:string|null;
 status:"CANDIDATE"|"BLOCKED"; reason:Reason; engine:Engine|null;
 requiredInputs:readonly Need[]; contextState:FinancialContextV1["dataState"]|null;
 authorizesTrade:false; canInvoke:false;
};
const known=(v:unknown):v is FinancialTask=>typeof v==="string"&&(FINANCIAL_TASKS as readonly string[]).includes(v);

export function planFinancialResearch(task:unknown,context:FinancialContextV1):FinancialResearchPlan {
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  typeof context.instrument?.id==="string"&&context.instrument.id.length>0&&
  ["OBSERVED","STALE","UNAVAILABLE"].includes(context.dataState);
 const base:FinancialResearchPlan={version:"financial-router-v1",task:known(task)?task:null,
  instrumentId:valid?context.instrument.id:null,contextState:valid?context.dataState:null,
  status:"BLOCKED",reason:"UNKNOWN_TASK",engine:null,requiredInputs:[],authorizesTrade:false,canInvoke:false};
 if(!known(task))return base;
 if(task==="EXECUTION")return {...base,reason:"EXECUTION_FORBIDDEN"};
 if(!valid)return {...base,reason:"INVALID_CONTEXT"};
 const kind=context.instrument.kind;
 const candidate=(engine:Engine,requiredInputs:Need[]):FinancialResearchPlan=>
  ({...base,status:"CANDIDATE",reason:"ADAPTER_REQUIRED",engine,requiredInputs});
 const blocked=(reason:Reason,requiredInputs:Need[]=[]):FinancialResearchPlan=>({...base,reason,requiredInputs});
 switch(task){
 case "MARKET_OVERVIEW":
  return ["equity","depositary_receipt","etf","exchange_traded_product","fx_pair","cash_index","spot_reference","commodity_reference","crypto_spot"].includes(kind)
   ?candidate("MULTI_ASSET_SERIES",["EXACT_SERIES","SOURCE_RIGHTS"]):blocked("UNSUPPORTED_INSTRUMENT");
 case "COMPANY_FUNDAMENTALS":
  return kind==="equity"||kind==="depositary_receipt"?candidate("SEC_ISSUER_RESEARCH",["ISSUER_MAPPING","POINT_IN_TIME_FILINGS","SOURCE_RIGHTS"]):blocked("UNSUPPORTED_INSTRUMENT");
 case "EARNINGS":
  return kind==="equity"?candidate("EARNINGS_RESEARCH",["ISSUER_MAPPING","POINT_IN_TIME_FILINGS","SOURCE_RIGHTS"]):blocked("UNSUPPORTED_INSTRUMENT");
 case "VALUATION":
  return kind==="equity"?candidate("DCF",["ISSUER_MAPPING","POINT_IN_TIME_FILINGS","VALUATION_ASSUMPTIONS","SOURCE_RIGHTS"]):blocked("UNSUPPORTED_INSTRUMENT");
 case "FUND_HOLDINGS":
  return kind==="etf"?candidate("FUND_RESEARCH",["FUND_HOLDINGS_ARCHIVE","SOURCE_RIGHTS"]):blocked(kind==="exchange_traded_product"?"UNIMPLEMENTED_ENGINE":"UNSUPPORTED_INSTRUMENT");
 case "PORTFOLIO_RISK":
  return blocked("DEDICATED_SCOPE_REQUIRED",["PORTFOLIO_SCOPE","OWNER_AUTHORIZATION","PORTFOLIO_VALUATIONS"]);
 case "COMMODITY_RESEARCH":
  return kind==="commodity_reference"&&["WTI","BRENT","NATGAS"].includes(context.instrument.symbol)?candidate("COMMODITY_RESEARCH",["OFFICIAL_ENERGY_ARCHIVE","SOURCE_RIGHTS"]):blocked(kind==="commodity_reference"||kind==="spot_reference"?"UNIMPLEMENTED_ENGINE":"UNSUPPORTED_INSTRUMENT");
 case "FX_RESEARCH":
  return kind==="fx_pair"&&isEcbReferencePair(context.instrument.symbol)?candidate("FX_RESEARCH",["ECB_REFERENCE_ARCHIVE","SOURCE_RIGHTS"]):blocked(kind==="fx_pair"?"UNIMPLEMENTED_ENGINE":"UNSUPPORTED_INSTRUMENT");
 case "CRYPTO_RESEARCH": {
  const i=context.instrument,p=pilotCryptoInstrument(typeof i.baseCurrency==="string"?i.baseCurrency+"USDT":"");
  return p&&i.kind===p.kind&&i.id===p.id&&i.venue===p.venue&&i.currency===p.currency&&i.symbol===p.symbol?candidate("CRYPTO_RESEARCH",["PILOT_SCOPE","EXACT_SERIES","SOURCE_RIGHTS"]):blocked(kind==="crypto_spot"?"UNIMPLEMENTED_ENGINE":"UNSUPPORTED_INSTRUMENT");
 }
 case "TREASURY_CURVE":
  return blocked("DEDICATED_SCOPE_REQUIRED",["MACRO_SCOPE","TREASURY_CONTEXT_ARCHIVE","SOURCE_RIGHTS"]);
 case "MACRO":
  return blocked("DEDICATED_SCOPE_REQUIRED",["MACRO_SCOPE","SOURCE_RIGHTS"]);
 case "CHALLENGE":
 case "MEMORY":
  // No automatic mapping from a USD spot listing to the existing USDT pilot.
  return blocked("DEDICATED_SCOPE_REQUIRED",task==="MEMORY"?["PILOT_SCOPE","ACTOR_MEMORY","OWNER_AUTHORIZATION"]:["PILOT_SCOPE","EXACT_SERIES"]);
 }
}
