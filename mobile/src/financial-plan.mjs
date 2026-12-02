// Wire validation for the planning-only CORE contract. No local engine or data fetch.
export const planTasks=Object.freeze(["MARKET_OVERVIEW","COMPANY_FUNDAMENTALS","EARNINGS","VALUATION","FUND_HOLDINGS","COMMODITY_RESEARCH","FX_RESEARCH","CRYPTO_RESEARCH","TREASURY_CURVE","MACRO","PORTFOLIO_RISK","CHALLENGE","MEMORY"]);
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function planPayload(task,symbols){
 if(!planTasks.includes(task)||!Array.isArray(symbols)||symbols.length>4||new Set(symbols).size!==symbols.length||symbols.some(s=>typeof s!=="string"||!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(s)))return null;
 return {task,symbols:[...symbols]};
}
export function planScope(task,text,registry){
 if(typeof text!=="string"||!Array.isArray(registry))return null;
 const symbols=text.trim()?text.trim().toUpperCase().split(/[\s,]+/):[];
 const payload=planPayload(task,symbols);
 if(!payload)return null;
 const ids=symbols.map(s=>["BTCUSDT","ETHUSDT","SOLUSDT"].includes(s)?"spot:binance_us:"+s:registry.find(i=>i.symbol===s)?.id);
 return ids.every(id=>typeof id==="string"&&id.length>0)?{payload,ids}:null;
}
const engines=["MULTI_ASSET_SERIES","SEC_ISSUER_RESEARCH","CRYPTO_RESEARCH","FX_RESEARCH","COMMODITY_RESEARCH","FUND_RESEARCH","EARNINGS_RESEARCH","DCF","PORTFOLIO_PERFORMANCE","CONTEXTUAL_AGENT"];
const blocked=["UNSUPPORTED_INSTRUMENT","UNIMPLEMENTED_ENGINE","DEDICATED_SCOPE_REQUIRED"];
const needs=["EXACT_SERIES","SOURCE_RIGHTS","ECB_REFERENCE_ARCHIVE","TREASURY_CONTEXT_ARCHIVE","OFFICIAL_ENERGY_ARCHIVE","FUND_HOLDINGS_ARCHIVE","ISSUER_MAPPING","POINT_IN_TIME_FILINGS","VALUATION_ASSUMPTIONS","PORTFOLIO_SCOPE","OWNER_AUTHORIZATION","PORTFOLIO_VALUATIONS","MACRO_SCOPE","PILOT_SCOPE","ACTOR_MEMORY"];
export function decodeFinancialPlan(raw,scope){
 if(!scope||!planPayload(scope.payload?.task,scope.payload?.symbols)||!Array.isArray(scope.ids)||scope.ids.length!==scope.payload.symbols.length)return null;
 if(!exact(raw,["version","task","cutoffMs","status","plans","canInvoke","authorizesTrade","evidenceAvailable"])||raw.version!=="financial-scope-plan-v1"||raw.task!==scope.payload.task||!Number.isSafeInteger(raw.cutoffMs)||raw.cutoffMs<1e12||raw.cutoffMs>4102444800000||raw.canInvoke!==false||raw.authorizesTrade!==false||raw.evidenceAvailable!==false||raw.status!==(scope.ids.length?"PLANNED":"NEEDS_SCOPE")||!Array.isArray(raw.plans)||raw.plans.length!==scope.ids.length)return null;
 for(const [i,p] of raw.plans.entries()){
  if(!exact(p,["version","task","instrumentId","status","reason","engine","requiredInputs","contextState","authorizesTrade","canInvoke"])||p.version!=="financial-router-v1"||p.task!==raw.task||p.instrumentId!==scope.ids[i]||p.contextState!=="UNAVAILABLE"||p.canInvoke!==false||p.authorizesTrade!==false||!Array.isArray(p.requiredInputs)||p.requiredInputs.length>needs.length||new Set(p.requiredInputs).size!==p.requiredInputs.length||!p.requiredInputs.every(n=>needs.includes(n)))return null;
  if(p.status==="CANDIDATE"?p.reason!=="ADAPTER_REQUIRED"||!engines.includes(p.engine):p.status!=="BLOCKED"||!blocked.includes(p.reason)||p.engine!==null)return null;
 }
 return {status:raw.status,cutoffMs:raw.cutoffMs,plans:raw.plans.map((p,i)=>({symbol:scope.payload.symbols[i],status:p.status,reason:p.reason,engine:p.engine,requiredInputs:[...p.requiredInputs]}))};
}
