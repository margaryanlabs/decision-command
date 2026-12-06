/** Local explicit scenario analysis: reuse existing Portfolio What-If engine.
 * No portfolio uploads, trading or inferred shock probabilities. */
import {preparePortfolioStress} from "../../src/domain/veto-sentinel-observer-bridge.mjs";
import {portfolioWhatIf} from "../../src/domain/veto-portfolio-what-if.ts";
const num=x=>typeof x==="number"&&Number.isFinite(x);
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,remoteAllowed:false});
export function capitalStress(ledger,scenario,session,owner){
 const input=preparePortfolioStress(ledger,scenario,session,owner);
 if(input.state!=="WHAT_IF_INPUT")return fail(input.reason);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.valuationDate))return fail("INVALID_DATE");
 const date=new Date(input.valuationDate+"T00:00:00Z");
 if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==input.valuationDate)return fail("INVALID_DATE");
 const base=portfolioWhatIf(input.positions)?.base;
 if(!base||![base.total,base.pnl,base.stressedTotal,base.returnPct,base.largestWeightPct].every(num)||!base.impact.every(num)||!base.weights.every(num))return fail("STRESS_MODEL_UNAVAILABLE");
 const contributions=input.positions.map((p,i)=>({instrumentId:p.instrumentId,shockPct:p.shockPct,weightPct:base.weights[i],hypotheticalPnlUsd:base.impact[i]}));
 return {state:"HYPOTHETICAL_SCENARIO",modelVersion:"sentinel-csi-scenario-v0.1",valuationDate:input.valuationDate,baseCurrency:"USD",initialNavUsd:base.total,stressedNavUsd:base.stressedTotal,hypotheticalPnlUsd:base.pnl,hypotheticalReturnPct:base.returnPct,largestAllocationPct:base.largestWeightPct,contributions,assumption:input.assumption,score:null,probability:null,forecast:false,commercialReady:false,tradeAuthorized:false,remoteAllowed:false};
}
