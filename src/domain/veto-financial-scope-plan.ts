import {ASSETS} from "./asset-catalog.ts";
import {researchInstrument} from "./veto-global-instrument-registry.ts";
import {pilotCryptoInstrument} from "./veto-crypto-research.ts";
import {projectFinancialContext} from "./veto-financial-context.ts";
import {FINANCIAL_TASKS,planFinancialResearch,type FinancialTask} from "./veto-financial-router.ts";

// Planning only: exact server registry identities; no evidence or authority from client.
export function planFinancialScope(input:unknown,now:number){
 if(!input||typeof input!=="object"||Array.isArray(input)||!Number.isSafeInteger(now)||now<1e12||now>4102444800000)return null;
 const f=input as Record<string,unknown>;
 if(Object.keys(f).length!==2||!Object.hasOwn(f,"task")||!Object.hasOwn(f,"symbols"))return null;
 const task=f["task"],symbols=f["symbols"];
 if(typeof task!=="string"||task==="EXECUTION"||!(FINANCIAL_TASKS as readonly string[]).includes(task)||!Array.isArray(symbols)||symbols.length>4)return null;
 if(symbols.some(s=>typeof s!=="string"||!/^[A-Z0-9][A-Z0-9.-]{0,19}$/.test(s))||new Set(symbols).size!==symbols.length)return null;
 const instruments=symbols.map((s:string)=>pilotCryptoInstrument(s)??(Object.hasOwn(ASSETS,s)?researchInstrument(ASSETS[s]!):null));
 if(instruments.some(i=>i===null))return null;
 const plans=instruments.map(i=>planFinancialResearch(task as FinancialTask,projectFinancialContext(i!,now,null,null)));
 return {version:"financial-scope-plan-v1",task,cutoffMs:now,status:plans.length?"PLANNED":"NEEDS_SCOPE",plans,canInvoke:false,authorizesTrade:false,evidenceAvailable:false};
}
