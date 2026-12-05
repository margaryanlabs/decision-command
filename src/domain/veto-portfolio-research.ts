import {summarizePortfolioPerformance,historicalPortfolioTailRisk,comparePortfolioBenchmark,MAX_PORTFOLIO_PERFORMANCE_INPUT} from "./veto-portfolio-performance.ts";
import {portfolioWhatIf} from "./veto-portfolio-what-if.ts";
import {summarizeScenarioExposure} from "./veto-portfolio-exposure.ts";

/** Private portfolio projection. The server must independently authenticate
 * actor, check portfolio ownership and verify the immutable archive before
 * calling. Equality checks here are defense in depth, not authorization.
 * Never expose inputs or actor IDs to an external planner.
 */
type PortfolioScope={actorId:string;portfolioId:string;cutoffMs:number;currency:string;receiptId:string;availableMs:number};
type Position={instrumentId:string;valueUsd:number;shockPct:number};
type Archive={ownerId:string;portfolioId:string;receiptId:string;availableMs:number;currency:string;valuationsCsv:string;benchmarkCsv:string|null;
 stress:{date:string;positions:Position[]}|null};
type Performance=ReturnType<typeof summarizePortfolioPerformance>;
type Reason="NONE"|"INVALID_SCOPE"|"MISSING_ARCHIVE"|"SCOPE_MISMATCH"|"INVALID_VALUATIONS"|"AFTER_CUTOFF";
export type PortfolioResearch={version:"portfolio-research-v1";state:"OBSERVED"|"UNAVAILABLE";reason:Reason;
 currency:string|null;cutoffMs:number|null;receiptId:string|null;
 performance:Omit<Performance,"history">|null;tailRisk:ReturnType<typeof historicalPortfolioTailRisk>|null;
 benchmark:{benchmarkReturn:number;excessReturn:number;matchedDates:number;valuationDates:number;risk:ReturnType<typeof comparePortfolioBenchmark>["risk"]}|null;
 stress:{state:"HYPOTHETICAL";returnPct:number;pnlUsd:number;stressedTotalUsd:number;largestWeightPct:number;exposure:ReturnType<typeof summarizeScenarioExposure>}|null;
 correlation:null;authorizesTrade:false};
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const currency=(v:unknown):v is string=>typeof v==="string"&&/^[A-Z]{3}$/.test(v);

export function researchPortfolio(scope:PortfolioScope,e:Archive|null):PortfolioResearch{
 const valid=id(scope?.actorId)&&id(scope.portfolioId)&&hash(scope.receiptId)&&stamp(scope.cutoffMs)&&
  stamp(scope.availableMs)&&scope.availableMs<=scope.cutoffMs&&currency(scope.currency);
 const blank:PortfolioResearch={version:"portfolio-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",currency:valid?scope.currency:null,
  cutoffMs:valid?scope.cutoffMs:null,receiptId:null,performance:null,tailRisk:null,benchmark:null,stress:null,correlation:null,authorizesTrade:false};
 if(!valid)return blank;
 if(!e)return {...blank,reason:"MISSING_ARCHIVE"};
 if(e.ownerId!==scope.actorId||e.portfolioId!==scope.portfolioId||e.receiptId!==scope.receiptId||
  e.availableMs!==scope.availableMs||e.currency!==scope.currency)return {...blank,reason:"SCOPE_MISMATCH"};
 if(typeof e.valuationsCsv!=="string"||e.valuationsCsv.length>MAX_PORTFOLIO_PERFORMANCE_INPUT)return {...blank,reason:"INVALID_VALUATIONS"};
 let p:Performance;
 try{p=summarizePortfolioPerformance(e.valuationsCsv);}catch{return {...blank,reason:"INVALID_VALUATIONS"};}
 // A date-only end-of-day mark is not known before the end of its UTC date.
 const closeEnd=Date.parse(p.closeDate)+86400000;
 if(!Number.isFinite(closeEnd)||closeEnd>scope.availableMs)return {...blank,reason:"AFTER_CUTOFF"};
 const {history,...performance}=p;
 if(!Object.values(performance).every(v=>typeof v==="string"||v===null||finite(v)))return {...blank,reason:"INVALID_VALUATIONS"};
 const tail=historicalPortfolioTailRisk(p);
 let benchmark:PortfolioResearch["benchmark"]=null;
 if(typeof e.benchmarkCsv==="string"&&e.benchmarkCsv.length<=MAX_PORTFOLIO_PERFORMANCE_INPUT){
  try{
   const rows=e.benchmarkCsv.replace(/^\ufeff/,"").trim().split(/\r?\n/).slice(1);
   if(rows.every(row=>{const t=Date.parse((row.split(",")[0]??"").trim());return Number.isFinite(t)&&t+86400000<=scope.availableMs;})){
    const {points,...b}=comparePortfolioBenchmark(p,e.benchmarkCsv,scope.currency);
    if([b.benchmarkReturn,b.excessReturn].every(Number.isFinite)&&
      (b.risk.status!=="ready"||[b.risk.trackingError,b.risk.informationRatio??0].every(Number.isFinite)))benchmark=b;
   }
  }catch{/* optional benchmark unavailable; keep validated actuals */}
 }
 let stress:PortfolioResearch["stress"]=null;
 if(scope.currency==="USD"&&e.stress?.date===p.closeDate&&Array.isArray(e.stress.positions)&&e.stress.positions.length<=30&&
  e.stress.positions.every(x=>x&&id(x.instrumentId)&&finite(x.valueUsd)&&x.valueUsd>=0&&finite(x.shockPct)&&x.shockPct>=-100&&x.shockPct<=1000)){
  const rows=e.stress.positions.map(x=>({instrumentId:x.instrumentId,baseUsd:x.valueUsd,proposedUsd:x.valueUsd,shockPct:x.shockPct}));
  const s=portfolioWhatIf(rows)?.base;
  // Align with the rebalancing tolerance: half a cent and one basis point of NAV.
  if(s&&p.closingValue>0&&Math.abs(s.total-p.closingValue)<=Math.min(0.005,p.closingValue*0.0001)&&[s.returnPct,s.pnl,s.stressedTotal,s.largestWeightPct].every(Number.isFinite))
   stress={state:"HYPOTHETICAL",returnPct:s.returnPct,pnlUsd:s.pnl,stressedTotalUsd:s.stressedTotal,largestWeightPct:s.largestWeightPct,
    exposure:summarizeScenarioExposure(s.weights,s.impact)};
 }
 return {...blank,state:"OBSERVED",reason:"NONE",receiptId:scope.receiptId,performance,tailRisk:tail,benchmark,stress};
}
