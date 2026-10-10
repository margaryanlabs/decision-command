/** VETO Research 020 — bounded public and operator-approved evidence health.
 * Does not authenticate exchange quotes or imply trading/research success.
 */
export type ResearchHealthPoint={
  marketTs:string;sourceClockDeltaSeconds:number;gapSeconds:number|null;
  accountPoints:number;accountMismatches:number;
};
export type ResearchHealthPublishedH017={
 experimentKey:string;forecasts:number;scored:number;missedWorkerEvents:number;
 researchAuthority:"NOT_VALIDATED";
};
export type ResearchHealthReport={
 schemaVersion:1;protocol:"veto-research-monitor-020";
 researchAuthority:"NOT_VALIDATED";dataAuthenticity:"UNVERIFIED_CANONICAL_FEATURE";
 tradingEnabled:false;runKey:string;symbol:string;status:"ACTIVE"|"HALTED";
 serverTime:string;precommittedAt:string;lastMarketTs:string|null;
 lastReceivedAt:string|null;actualLastMarketTs:string|null;
 reportedObservations:number;storedObservations:number;modelCount:number;
 expectedEquityPoints:number;actualEquityPoints:number;modeledFills:number;
 displayedWindowCount:number;samplingGapsOver240Seconds:number;
 largestSamplingGapSeconds:number|null;negativeSourceClockCount:number;
 medianSourceClockDeltaSeconds:number|null;
 incompleteMarkSets:number;mismatchedEquityRowsInWindow:number;latestAccountMismatchCount:number;
 recentWindow:ResearchHealthPoint[];
 publishedHypothesis:ResearchHealthPublishedH017|null;
};
export type ResearchMonitorStage=
 "RECORDING"|"SAMPLING_WARNING"|"SOURCE_DELAYED"|"ACCOUNTING_HOLD"|"NO_OBSERVATIONS";
export type ResearchMonitorFinding=
 "OBSERVATION_COUNT_MISMATCH"|"EQUITY_ROW_COUNT_MISMATCH"|"LAST_SOURCE_MARK_MISMATCH"|
 "ACCOUNTING_RECONCILIATION_FAILED"|"MODEL_COUNT_UNEXPECTED"|
 "INCOMPLETE_RECENT_SOURCE_MARK"|"SOURCE_DELAYED"|"SOURCE_IN_FUTURE"|
 "SAMPLING_GAPS_GT240"|"SOURCE_CLOCK_SKEW"|"NO_OBSERVATIONS"|"RISK_HALTED";
export type ResearchMonitorState={
  stage:ResearchMonitorStage;findings:ResearchMonitorFinding[];
  sourceAgeSeconds:number|null;windowCount:number;
  observedMinuteCoveragePct:number;
  wholeLedgerCountsAligned:boolean;latestAccountsReconciled:boolean;
  scientificValidated:false;liveTradingEnabled:false;
};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const num=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const natural=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0;
const date=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(x)&&Number.isFinite(Date.parse(x));
const nullableDate=(x:unknown)=>x===null||date(x);
const nullableNumber=(x:unknown)=>x===null||num(x);
const time=(v:string)=>Date.parse(v);
export function parseResearchMonitor(v:unknown):ResearchHealthReport{
 if(!obj(v)||v["schemaVersion"]!==1||v["protocol"]!=="veto-research-monitor-020"||
    v["researchAuthority"]!=="NOT_VALIDATED"||
    v["dataAuthenticity"]!=="UNVERIFIED_CANONICAL_FEATURE"||
    v["tradingEnabled"]!==false||
    typeof v["runKey"]!=="string"||v["runKey"].length<8||
    typeof v["symbol"]!=="string"||!["BTC","ETH","SOL"].includes(v["symbol"])||
    !["ACTIVE","HALTED"].includes(String(v["status"]))||
    !date(v["serverTime"])||!date(v["precommittedAt"])||
    !nullableDate(v["lastMarketTs"])||!nullableDate(v["lastReceivedAt"])||
    !nullableDate(v["actualLastMarketTs"])||
    !natural(v["reportedObservations"])||!natural(v["storedObservations"])||
    !natural(v["modelCount"])||v["modelCount"]>20||
    !natural(v["expectedEquityPoints"])||!natural(v["actualEquityPoints"])||
    !natural(v["modeledFills"])||!natural(v["displayedWindowCount"])||
    !natural(v["samplingGapsOver240Seconds"])||
    !nullableNumber(v["largestSamplingGapSeconds"])||
    !natural(v["negativeSourceClockCount"])||
    !nullableNumber(v["medianSourceClockDeltaSeconds"])||
    !natural(v["incompleteMarkSets"])||
    !natural(v["mismatchedEquityRowsInWindow"])||
    !natural(v["latestAccountMismatchCount"])||
    !Array.isArray(v["recentWindow"])||v["recentWindow"].length>120||
    v["recentWindow"].length!==v["displayedWindowCount"])
  throw new Error("INVALID_RESEARCH_MONITOR_PROTOCOL");
 if(v["expectedEquityPoints"]!==v["reportedObservations"]*v["modelCount"])
  throw new Error("INVALID_EXPECTED_LEDGER_MATH");
 if(v["reportedObservations"]===0&&v["lastMarketTs"]!==null)
  throw new Error("IMPOSSIBLE_EMPTY_MARKET_TIMESTAMP");
 let prev=0;
 const recentWindow:ResearchHealthPoint[]=v["recentWindow"].map((p:unknown,i:number)=>{
   if(!obj(p)||!date(p["marketTs"])||!num(p["sourceClockDeltaSeconds"])||
      !natural(p["accountPoints"])||!natural(p["accountMismatches"])||
      !nullableNumber(p["gapSeconds"])||
      (p["gapSeconds"]!==null&&(p["gapSeconds"]<=0))||
      (i===0&&p["gapSeconds"]!==null))throw new Error("INVALID_MONITOR_SAMPLE");
   const curr=time(p["marketTs"]);
   if(curr<=time(v["precommittedAt"] as string)||curr<=prev)
     throw new Error("NON_MONOTONIC_MONITOR_TIMESTAMPS");
   if(i>0&&(!num(p["gapSeconds"])||Math.abs(p["gapSeconds"]-(curr-prev)/1000)>0.01))
     throw new Error("INCONSISTENT_MONITOR_INTERVAL");
   prev=curr;
   return {
     marketTs:p["marketTs"] as string,
     sourceClockDeltaSeconds:p["sourceClockDeltaSeconds"] as number,
     gapSeconds:p["gapSeconds"] as number|null,
     accountPoints:p["accountPoints"] as number,
     accountMismatches:p["accountMismatches"] as number,
   };
 });
 if(recentWindow.length&&v["actualLastMarketTs"]!==recentWindow.at(-1)!.marketTs)
   throw new Error("SOURCE_LEDGER_REPORT_MISMATCH");
 let publishedHypothesis:ResearchHealthPublishedH017|null=null;
 if(v["publishedHypothesis"]!==null){
   const p=v["publishedHypothesis"];
   if(!obj(p)||typeof p["experimentKey"]!=="string"||
      p["researchAuthority"]!=="NOT_VALIDATED"||
      !natural(p["forecasts"])||!natural(p["scored"])||
      !natural(p["missedWorkerEvents"])||
      p["scored"]+p["missedWorkerEvents"]>p["forecasts"])
     throw new Error("INVALID_PUBLISHED_HYPOTHESIS");
   publishedHypothesis=p as ResearchHealthPublishedH017;
 }
 return {...v,recentWindow,publishedHypothesis} as ResearchHealthReport;
}
export function assessResearchMonitor(r:ResearchHealthReport,now=Date.now()):ResearchMonitorState{
 if(!num(now))throw new Error("INVALID_MONITOR_TIME");
 const findings:ResearchMonitorFinding[]=[];
 const flag=(f:ResearchMonitorFinding)=>{if(!findings.includes(f))findings.push(f);};
 if(r.reportedObservations===0||r.storedObservations===0)flag("NO_OBSERVATIONS");
 if(r.reportedObservations!==r.storedObservations)flag("OBSERVATION_COUNT_MISMATCH");
 if(r.actualEquityPoints!==r.expectedEquityPoints)flag("EQUITY_ROW_COUNT_MISMATCH");
 if(r.modelCount!==5)flag("MODEL_COUNT_UNEXPECTED");
 if(r.lastMarketTs!==r.actualLastMarketTs)flag("LAST_SOURCE_MARK_MISMATCH");
 if(r.latestAccountMismatchCount>0||r.mismatchedEquityRowsInWindow>0)
    flag("ACCOUNTING_RECONCILIATION_FAILED");
 if(r.incompleteMarkSets>0||r.recentWindow.some(p=>p.accountPoints!==r.modelCount))
    flag("INCOMPLETE_RECENT_SOURCE_MARK");
 const age=r.lastMarketTs?(now-time(r.lastMarketTs))/1000:null;
 if(age!==null&&age>180)flag("SOURCE_DELAYED");
 if(age!==null&&age< -5)flag("SOURCE_IN_FUTURE");
 if(r.samplingGapsOver240Seconds>0)flag("SAMPLING_GAPS_GT240");
 if(r.negativeSourceClockCount>0)flag("SOURCE_CLOCK_SKEW");
 if(r.status==="HALTED")flag("RISK_HALTED");
 const wholeLedgerCountsAligned=!findings.includes("OBSERVATION_COUNT_MISMATCH")&&!findings.includes("EQUITY_ROW_COUNT_MISMATCH");
 const latestAccountsReconciled=!findings.includes("ACCOUNTING_RECONCILIATION_FAILED")&&!findings.includes("INCOMPLETE_RECENT_SOURCE_MARK")&&!findings.includes("MODEL_COUNT_UNEXPECTED");
 const accounting= !wholeLedgerCountsAligned||!latestAccountsReconciled||findings.includes("LAST_SOURCE_MARK_MISMATCH");
 const delayed=findings.includes("SOURCE_DELAYED")||findings.includes("SOURCE_IN_FUTURE");
 const gaps=findings.includes("SAMPLING_GAPS_GT240")||findings.includes("RISK_HALTED");
 const stage:ResearchMonitorStage=findings.includes("NO_OBSERVATIONS")?"NO_OBSERVATIONS":
    accounting?"ACCOUNTING_HOLD":delayed?"SOURCE_DELAYED":gaps?"SAMPLING_WARNING":"RECORDING";
 let coverage=0;
 if(r.recentWindow.length){
   const from=time(r.recentWindow[0]!.marketTs);
   const to=time(r.recentWindow.at(-1)!.marketTs);
   const nominal=Math.max(1,Math.floor((to-from)/60000)+1);
   const buckets=new Set(r.recentWindow.map(x=>Math.floor((time(x.marketTs)-from)/60000)));
   coverage=100*Math.min(1,buckets.size/nominal);
 }
 return {stage,findings,sourceAgeSeconds:age,windowCount:r.recentWindow.length,
   observedMinuteCoveragePct:coverage,wholeLedgerCountsAligned,latestAccountsReconciled,
   scientificValidated:false,liveTradingEnabled:false};
}
