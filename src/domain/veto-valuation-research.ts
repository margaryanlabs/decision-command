import {discountedCashFlow,reverseDcfGrowth,dcfSensitivity,dcfMarginToTarget,type DcfAssumptions,type DcfValuation} from "./veto-invest-dcf.ts";
import type {FinancialContextV1} from "./veto-financial-context";
import type {EquityResearch} from "./veto-equity-research";

/** Scenario research, not a price target. Reported OCF minus capex is not FCFF.
 * All model inputs below are explicit user assumptions, never inferred from SEC
 * cash flows, net debt, a current quote or the availability of a receipt.
 * Context and report are trusted server projections, not client input.
 */
type ScenarioName="BEAR"|"BASE"|"BULL";
type Scenario={name:ScenarioName;growth:number;discount:number;terminalGrowth:number};
export type ValuationInputs={
 currency:"USD";baseFcff:number;netDebt:number;years:number;
 scenarios:Scenario[];sensitivityStep:number;targetEnterpriseValue:number|null;
};
type Outcome={name:ScenarioName;assumptions:DcfAssumptions;valuation:DcfValuation;terminalValueShare:number};
type Reason="NONE"|"INVALID_SCOPE"|"UNVERIFIED_REPORT"|"INVALID_ASSUMPTIONS"|"INCONSISTENT_SCENARIOS";
type ValuationUncertainty={
 version:"valuation-uncertainty-v1";basis:"DETERMINISTIC_SCENARIOS_NOT_PROBABILITIES";
 scenarioEnterpriseValue:{min:number;max:number};baseTerminalValueShare:number;
 baseDiscountLessTerminalGrowth:number;terminalValueMajority:boolean;
 sensitivityStep:number;sensitivityValidCells:number;sensitivityTotalCells:number;
 sensitivityEnterpriseValue:{min:number;max:number}|null;
};
export type ValuationResearch={
 version:"valuation-research-v1";state:"SCENARIO_ONLY"|"UNAVAILABLE";reason:Reason;
 instrumentId:string|null;cutoffMs:number|null;receiptId:string|null;currency:"USD";
 assumptionSource:"USER_ASSUMPTIONS";reportReference:{periodEnd:string;filed:string;reportedOcfLessCapex:number|null}|null;
 scenarios:Outcome[];sensitivity:ReturnType<typeof dcfSensitivity>;uncertainty:ValuationUncertainty|null;
 targetEnterpriseValue:number|null;impliedGrowth:number|null;enterpriseValueMargin:number|null;
 authorizesTrade:false;
};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const utcDay=(value:unknown):value is string=>{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const ms=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
};

/** Match the conservative day-level filing admission used by researchEquity. */
function reportAvailable(report:EquityResearch["annual"][number],availableMs:number):boolean{
 if(!utcDay(report.end)||!utcDay(report.filed)||report.end>report.filed)return false;
 return report.filed<new Date(availableMs).toISOString().slice(0,10);
}

export function researchValuation(context:FinancialContextV1,equity:EquityResearch|null,input:ValuationInputs):ValuationResearch{
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  context.instrument?.kind==="equity"&&context.instrument.currency==="USD"&&
  typeof context.instrument.id==="string"&&context.instrument.id.length>0&&
  Number.isSafeInteger(context.cutoffMs)&&context.cutoffMs>0&&context.cutoffMs<=4102444800000;
 const blank:ValuationResearch={version:"valuation-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",
  instrumentId:valid?context.instrument.id:null,cutoffMs:valid?context.cutoffMs:null,receiptId:null,currency:"USD",
  assumptionSource:"USER_ASSUMPTIONS",reportReference:null,scenarios:[],sensitivity:null,uncertainty:null,targetEnterpriseValue:null,
  impliedGrowth:null,enterpriseValueMargin:null,authorizesTrade:false};
 if(!valid)return blank;
 const obs=context.observation;
 const report=equity?.annual?.[0];
 if(context.dataState!=="OBSERVED"||obs?.source!=="SEC_EDGAR"||obs.observationKind!=="FILING"||
    obs.instrumentId!==context.instrument.id||!Number.isSafeInteger(obs.availableMs)||obs.availableMs<0||obs.availableMs>context.cutoffMs||
    !equity||equity.version!=="equity-research-v1"||equity.state!=="OBSERVED"||equity.authorizesTrade!==false||
    equity.instrumentId!==context.instrument.id||equity.cutoffMs!==context.cutoffMs||
    typeof equity.receiptId!=="string"||!/^[a-f0-9]{64}$/.test(equity.receiptId)||equity.receiptId!==obs.evidenceId||!report||!reportAvailable(report,obs.availableMs))
  return {...blank,reason:"UNVERIFIED_REPORT"};
 if(!input||input.currency!=="USD"||!finite(input.baseFcff)||input.baseFcff<=0||!finite(input.netDebt)||
    !Number.isInteger(input.years)||input.years<3||input.years>10||
    !finite(input.sensitivityStep)||input.sensitivityStep<=0||input.sensitivityStep>0.1||
    (input.targetEnterpriseValue!==null&&(!finite(input.targetEnterpriseValue)||input.targetEnterpriseValue<=0))||
    !Array.isArray(input.scenarios)||input.scenarios.length!==3)
  return {...blank,reason:"INVALID_ASSUMPTIONS"};
 const names:ScenarioName[]=["BEAR","BASE","BULL"];
 const outcomes:Outcome[]=[];
 for(const name of names){
  const matches=input.scenarios.filter(s=>s?.name===name);
  if(matches.length!==1)return {...blank,reason:"INVALID_ASSUMPTIONS"};
  const s=matches[0]!;
  if(!finite(s.growth)||!finite(s.discount)||!finite(s.terminalGrowth))return {...blank,reason:"INVALID_ASSUMPTIONS"};
  const assumptions:DcfAssumptions={baseFcff:input.baseFcff,netDebt:input.netDebt,years:input.years,
   growth:s.growth,discount:s.discount,terminalGrowth:s.terminalGrowth};
  const valuation=discountedCashFlow(assumptions);
  if(!valuation||valuation.enterpriseValue<=0||!Object.values(valuation).every(Number.isFinite))return {...blank,reason:"INVALID_ASSUMPTIONS"};
  const terminalValueShare=valuation.presentValueOfTerminal/valuation.enterpriseValue;
  if(!Number.isFinite(terminalValueShare))return {...blank,reason:"INVALID_ASSUMPTIONS"};
  outcomes.push({name,assumptions,valuation,terminalValueShare});
 }
 const [bear,base,bull]=outcomes;
 if(!bear||!base||!bull||bear.valuation.enterpriseValue>base.valuation.enterpriseValue||
    base.valuation.enterpriseValue>bull.valuation.enterpriseValue)
  return {...blank,reason:"INCONSISTENT_SCENARIOS"};
 const target=input.targetEnterpriseValue;
 const sensitivity=dcfSensitivity(base.assumptions,input.sensitivityStep);
 const cells=sensitivity?.rows.flatMap(row=>row.values)??[];
 const validCells=cells.filter(finite);
 const uncertainty:ValuationUncertainty={version:"valuation-uncertainty-v1",basis:"DETERMINISTIC_SCENARIOS_NOT_PROBABILITIES",
  scenarioEnterpriseValue:{min:bear.valuation.enterpriseValue,max:bull.valuation.enterpriseValue},
  baseTerminalValueShare:base.terminalValueShare,
  baseDiscountLessTerminalGrowth:base.assumptions.discount-base.assumptions.terminalGrowth,
  terminalValueMajority:base.terminalValueShare>0.5,
  sensitivityStep:input.sensitivityStep,sensitivityValidCells:validCells.length,sensitivityTotalCells:cells.length,
  sensitivityEnterpriseValue:validCells.length?{min:Math.min(...validCells),max:Math.max(...validCells)}:null};
 return {...blank,state:"SCENARIO_ONLY",reason:"NONE",receiptId:equity.receiptId,
  reportReference:{periodEnd:report.end,filed:report.filed,reportedOcfLessCapex:finite(report.freeCashFlow)?report.freeCashFlow:null},
  scenarios:outcomes,sensitivity,uncertainty,targetEnterpriseValue:target,
  impliedGrowth:target===null?null:reverseDcfGrowth(base.assumptions,target),
  enterpriseValueMargin:target===null?null:dcfMarginToTarget(base.valuation,target)};
}
