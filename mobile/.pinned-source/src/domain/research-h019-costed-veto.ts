/**
 * Financial Frontier H019: descriptive cost-sensitivity of a fixed
 * always-long vs flat CASH benchmark conditioned on published VETO/WAIT.
 *
 * This module never models a real VETO order, execution fill, avoided loss,
 * portfolio, or proven causal trading benefit. All costs are hypothetical,
 * disclosed scenarios, NOT observed venue costs.
 */
import type {H018Report,H018Observation,H018Horizon} from "./research-h018-point-in-time.ts";

export const H019_SCENARIOS=[
  {id:"ZERO" as const,feePerSideBps:0,spreadRoundtripBps:0,slippagePerSideBps:0,fundingBpsPerHour:0},
  {id:"ILLUSTRATIVE" as const,feePerSideBps:5,spreadRoundtripBps:2,slippagePerSideBps:2,fundingBpsPerHour:.5},
  {id:"STRESS" as const,feePerSideBps:10,spreadRoundtripBps:5,slippagePerSideBps:5,fundingBpsPerHour:2},
] as const;
export type H019ScenarioId=typeof H019_SCENARIOS[number]["id"];
export type H019Scenario=typeof H019_SCENARIOS[number];
export type H019Decision="WAIT"|"VETO";
export type H019Cohort={
  decision:H019Decision;
  count:number;
  benchmarkLossHours:number;benchmarkUpsideHours:number;flatAdvantageHours:number;
  meanLongNetBps:number|null;medianLongNetBps:number|null;
  meanFlatMinusLongBps:number|null;
  benchmarkLossSharePercent:number|null;
};
export type H019ScenarioResult={
  id:H019ScenarioId;costRoundtripBps:number;
  cohorts:H019Cohort[];
  // Conditional difference cancels fixed transaction cost. This measures
  // price association, not the dollar value of a VETO policy.
  observedWaitMinusVetoGrossBps:number|null;
  negativeControlShift7Bps:number|null;
  negativeControlShift19Bps:number|null;
};
export type H019Study={
  protocol:"H019_FIXED_UTC_CLOSE_OBSERVATIONAL_V1";
  status:"DESCRIPTIVE_ONLY"|"THIN_COHORT"|"INVALID_INPUT";
  instrument:string;venue:string;horizon:H018Horizon|null;
  availableAnchors:number;selectedAnchors:number;excludedOtherStates:number;
  distinctUtcDays:number;independentHoldout:false;
  studyStart:string|null;studyEnd:string|null;
  scenarios:H019ScenarioResult[];
  limitations:readonly string[];
};
const states=["WAIT","VETO","ENTER_LONG","ENTER_SHORT"] as const;
const limits=[
  "NO ACTUAL VETO PROFITS OR AVOIDED LOSSES: flat-cash vs always-long is a stylized benchmark, not a real executable policy.",
  "Market entry at the exact closed-candle price is not guaranteed. Public candle closes are not quotes or fills.",
  "Fees, spread, slippage and funding are fixed hypothetical scenarios, not verified venue costs. Real impact may exceed assumptions.",
  "WAIT and VETO both represent no-trade states in this particular counterfactual; other decisions are excluded rather than assigned fake executions.",
  "Fixed UTC anchors and 1h or 4h holding periods were inherited from H018. Data points can still be dependent by market regime.",
  "Same-venue hindsight cohorts and two fixed circular-shift controls are descriptive and NOT independent holdout, statistical significance or validated alpha.",
  "Costed always-long outcomes should never grant model promotion, financial advice, or execution/risk authority.",
] as const;
const cost=(s:H019Scenario,h:H018Horizon)=>
  2*(s.feePerSideBps+s.slippagePerSideBps)+s.spreadRoundtripBps+h*s.fundingBpsPerHour;
const avg=(v:number[]):number|null=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
function med(v:number[]):number|null{
 if(!v.length)return null;
 const s=[...v].sort((a,b)=>a-b),i=Math.floor(s.length/2);
 return s.length%2?s[i]!:(s[i-1]!+s[i]!)/2;
}
function classify(rows:readonly H018Observation[],scenario:H019Scenario,h:H018Horizon):H019Cohort[]{
 const fee=cost(scenario,h);
 return (["WAIT","VETO"] as H019Decision[]).map(decision=>{
   const selected=rows.filter(x=>x.decision===decision);
   const net=selected.map(x=>x.realizedMarketReturnBps-fee);
   const losses=net.filter(v=>v<0).length,upsides=net.filter(v=>v>0).length;
   return{
     decision,count:selected.length,
     benchmarkLossHours:losses,benchmarkUpsideHours:upsides,
     flatAdvantageHours:losses,
     meanLongNetBps:avg(net),medianLongNetBps:med(net),
     meanFlatMinusLongBps:avg(net)===null?null:-avg(net)!,
     benchmarkLossSharePercent:net.length?100*losses/net.length:null,
   };
 });
}
function separation(rows:readonly H018Observation[],labels:readonly H019Decision[]):number|null{
 const wait:number[]=[],veto:number[]=[];
 rows.forEach((o,i)=>{
   const group=labels[i]==="WAIT"?wait:veto;
   group.push(o.realizedMarketReturnBps);
 });
 const a=avg(wait),b=avg(veto);
 return a===null||b===null?null:a-b;
}
const shift=(labels:readonly H019Decision[],amount:number):H019Decision[]=>labels.map((_,i)=>labels[(i+amount)%labels.length]!);
export function calculateH019(report:H018Report):H019Study{
 const base=(status:H019Study["status"]):H019Study=>({
   protocol:"H019_FIXED_UTC_CLOSE_OBSERVATIONAL_V1",status,
   instrument:report?.instrument??"UNKNOWN",venue:report?.venue??"UNKNOWN",horizon:report?.horizon??null,
   availableAnchors:report?.eligibleAnchors??0,selectedAnchors:0,excludedOtherStates:0,
   distinctUtcDays:0,independentHoldout:false,studyStart:null,studyEnd:null,
   scenarios:[],limitations:limits,
 });
 if(!report||report.status==="INVALID_SOURCE"||report.status==="EMPTY"||
  !["BTC","ETH","SOL"].includes(report.instrument)||!["Binance USDⓈ-M","Hyperliquid"].includes(report.venue)||
  ![1,4].includes(report.horizon)||
  !Array.isArray(report.observations)||report.observations.length!==report.eligibleAnchors||
  report.eligibleAnchors<0||report.eligibleAnchors>5000)return base("INVALID_INPUT");
 let prev=Number.NEGATIVE_INFINITY;
 for(const o of report.observations){
   if(!o||!Number.isFinite(o.at)||o.at<=prev||!Number.isFinite(o.forwardCloseAt)||
     o.at%(report.horizon*3_600_000)!==0||
     o.forwardCloseAt!==o.at+report.horizon*3_600_000||
     !Number.isFinite(o.realizedMarketReturnBps)||o.realizedMarketReturnBps<=-10_000||
     Math.abs(o.realizedMarketReturnBps)>1_000_000||
     !states.includes(o.decision)||!Number.isFinite(o.stateAgeSeconds)||
     o.stateAgeSeconds<0||o.stateAgeSeconds>1800)return base("INVALID_INPUT");
   if(prev!==Number.NEGATIVE_INFINITY&&o.at-prev<report.horizon*3_600_000)return base("INVALID_INPUT");
   prev=o.at;
 }
 const rows=report.observations.filter(o=>o.decision==="WAIT"||o.decision==="VETO");
 const days=new Set(rows.map(o=>new Date(o.at).toISOString().slice(0,10)));
 const enoughWait=rows.filter(o=>o.decision==="WAIT").length>=20;
 const enoughVeto=rows.filter(o=>o.decision==="VETO").length>=20;
 const largeEnough=report.status==="OBSERVED"&&enoughWait&&enoughVeto&&days.size>=7;
 const labels=rows.map(x=>x.decision as H019Decision);
 const observed=largeEnough?separation(rows,labels):null;
 const seven=largeEnough&&rows.length>19?separation(rows,shift(labels,7)):null;
 const nineteen=largeEnough&&rows.length>19?separation(rows,shift(labels,19)):null;
 const scenarios:H019ScenarioResult[]=H019_SCENARIOS.map(s=>({
   id:s.id,costRoundtripBps:cost(s,report.horizon),
   cohorts:classify(rows,s,report.horizon),
   observedWaitMinusVetoGrossBps:observed,
   negativeControlShift7Bps:seven,negativeControlShift19Bps:nineteen,
 }));
 return{
  ...base(largeEnough?"DESCRIPTIVE_ONLY":"THIN_COHORT"),
  availableAnchors:report.eligibleAnchors,selectedAnchors:rows.length,
  excludedOtherStates:report.eligibleAnchors-rows.length,distinctUtcDays:days.size,
  studyStart:rows.length?new Date(rows[0]!.at).toISOString():null,
  studyEnd:rows.length?new Date(rows.at(-1)!.forwardCloseAt).toISOString():null,
  scenarios,
 };
}
export function serializeH019(study:H019Study,createdAt=new Date().toISOString()){
 return{
   schema:"veto-h019-costed-cash-vs-always-long-v1",
   createdAt,study,
   method:{
     priceUnit:"public 1h perpetual trade close (NOT executable fill)",
     decisionUnit:"one UTC 1h or 4h anchor, only if preceding H018 decision <=30 minutes old",
     hypotheticalPolicy:"for WAIT/VETO stay flat; compare to forced LONG at each fixed anchor (not a real executed policy)",
     assumedCost:"roundtrip_bps = 2*(fee_per_side_bps+slippage_per_side_bps) + spread_roundtrip_bps + horizon_hours*funding_bps_per_hour",
     profiles:H019_SCENARIOS,
     separation:"WAIT mean gross future market bps MINUS VETO mean gross bps; fixed identical cost cancels",
     nullChecks:"fixed circular shift by 7 or 19 eligible recorded anchors, preserving class counts; not permutation significance",
     evidenceGate:"at least 20 WAIT, 20 VETO, 7 distinct UTC days, H018 OBSERVED; remains descriptive only",
     noAuthority:"never a trading recommendation or proof of saved capital",
   },
 };
}
