import type {planFinancialScope} from "./veto-financial-scope-plan";
import type {V3RightsScope} from "./veto-ai-v3-data-rights";
type Planner=typeof planFinancialScope;
export type CurrentTask="COMPANY_FUNDAMENTALS"|"EARNINGS"|"COMMODITY_RESEARCH"|"FX_RESEARCH"|"TREASURY_CURVE";
export type CurrentScope={task:CurrentTask;symbol:string|null;instrumentId:string|null;rightsScope:V3RightsScope};
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);

// Trusted planner resolves registry identities. No client-provided evidence or rights.
export function resolveCurrentScope(payload:unknown,now:number,planner:Planner):CurrentScope|null{
 if(!object(payload)||Object.keys(payload).length!==2||!Object.hasOwn(payload,"task")||!Object.hasOwn(payload,"symbols"))return null;
 const plan=planner(payload,now);
 if(!plan||!Array.isArray(payload["symbols"]))return null;
 const task=plan.task,symbol=payload["symbols"][0],p=plan.plans[0];
 if(task==="TREASURY_CURVE")return payload["symbols"].length===0&&plan.status==="NEEDS_SCOPE"&&plan.plans.length===0?{task,symbol:null,instrumentId:null,rightsScope:"US_TREASURY_PAR"}:null;
 if(payload["symbols"].length!==1||plan.plans.length!==1||typeof symbol!=="string"||!p||p.status!=="CANDIDATE"||!p.instrumentId)return null;
 if(task==="FX_RESEARCH"&&p.engine==="FX_RESEARCH")return {task,symbol,instrumentId:p.instrumentId,rightsScope:"ECB_REFERENCE"};
 if(task==="COMMODITY_RESEARCH"&&p.engine==="COMMODITY_RESEARCH"&&["WTI","BRENT","NATGAS"].includes(symbol)&&p.instrumentId==="commodity_reference:"+symbol)return {task,symbol,instrumentId:p.instrumentId,rightsScope:"EIA_FRED_SPOT"};
 if((task==="COMPANY_FUNDAMENTALS"||task==="EARNINGS")&&p.engine===(task==="EARNINGS"?"EARNINGS_RESEARCH":"SEC_ISSUER_RESEARCH")&&["AAPL","MSFT","NVDA"].includes(symbol))return {task,symbol,instrumentId:p.instrumentId,rightsScope:"SEC_NUMERIC_FACTS"};
 return null;
}
export function resolveCurrentBatch(payload:unknown,now:number,planner:Planner):CurrentScope[]|null{
 if(!object(payload)||Object.keys(payload).length!==1||!Array.isArray(payload["requests"])||payload["requests"].length<1||payload["requests"].length>4)return null;
 const scopes:CurrentScope[]=[],seen=new Set<string>();
 for(const request of payload["requests"]){
  const scope=resolveCurrentScope(request,now,planner);
  if(!scope)return null;
  const key=JSON.stringify([scope.task,scope.instrumentId]);
  if(seen.has(key))return null;
  seen.add(key);scopes.push(scope);
 }
 return scopes;
}
