/**
 * HELIX PRIVATE / risk-mandate preview contract v1.
 *
 * Profiles encode maximum permitted PAPER budgets, not return targets.
 * This module cannot authorize a bot, open orders or mutate a stored run.
 * Server-enforced limits will be bound to the owner only after a separate
 * validated QA migration and paper-run acceptance tests.
 */
export type HelixRiskMode="CAPITAL_GUARD"|"BALANCED"|"DYNAMIC";
export type HelixPaperSymbol="BTC"|"ETH"|"SOL";
export type HelixDirectionFilter="BOTH"|"LONG_ONLY"|"SHORT_ONLY";
export type HelixRiskPreset={
  id:HelixRiskMode;
  label:string;
  maxRiskPerTradePct:number;
  maxDailyStopPct:number;
  maxPeakDrawdownPct:number;
  maxGrossExposurePct:number;
  maxHoldingHours:number;
  maxTradesPerDay:number;
  maxSpreadBps:number;
  minBookDepthUsd:number;
  leverage:1;
  allowsDisablingStop:false;
  allowsLiveOrders:false;
};
export const HELIX_RISK_HARD_CEILINGS=Object.freeze({
  perTradePct:0.25,
  dailyStopPct:1.5,
  peakDrawdownPct:6,
  grossExposurePct:25,
  leverage:1,
  maxHoldingHours:72,
  maxTradesPerDay:4,
  maxSpreadBps:12,
  minBookDepthUsd:100_000,
  modeledRoundTripExecutionBps:20,
} as const);
export const HELIX_RISK_PRESETS:Readonly<Record<HelixRiskMode,HelixRiskPreset>>=
  Object.freeze({
    CAPITAL_GUARD:Object.freeze({
      id:"CAPITAL_GUARD",label:"Capital Guard",maxRiskPerTradePct:0.05,
      maxDailyStopPct:0.5,maxPeakDrawdownPct:2,maxGrossExposurePct:5,
      maxHoldingHours:24,maxTradesPerDay:1,maxSpreadBps:6,
      minBookDepthUsd:300_000,leverage:1,allowsDisablingStop:false,
      allowsLiveOrders:false,
    }),
    BALANCED:Object.freeze({
      id:"BALANCED",label:"Balanced",maxRiskPerTradePct:0.10,
      maxDailyStopPct:1,maxPeakDrawdownPct:4,maxGrossExposurePct:12,
      maxHoldingHours:48,maxTradesPerDay:2,maxSpreadBps:9,
      minBookDepthUsd:200_000,leverage:1,allowsDisablingStop:false,
      allowsLiveOrders:false,
    }),
    DYNAMIC:Object.freeze({
      id:"DYNAMIC",label:"Dynamic",maxRiskPerTradePct:0.25,
      maxDailyStopPct:1.5,maxPeakDrawdownPct:6,maxGrossExposurePct:25,
      maxHoldingHours:72,maxTradesPerDay:4,maxSpreadBps:12,
      minBookDepthUsd:100_000,leverage:1,allowsDisablingStop:false,
      allowsLiveOrders:false,
    }),
  });
export type HelixRiskSelection={
  mode:HelixRiskMode;
  riskPerTradePct:number;
  dailyStopPct:number;
  grossExposurePct:number;
  symbols:readonly HelixPaperSymbol[];
  direction:HelixDirectionFilter;
};
export type HelixRiskMandate={
  mode:HelixRiskMode;
  riskPerTradePct:number;
  dailyStopPct:number;
  grossExposurePct:number;
  peakDrawdownPct:number;
  maximumHoldingHours:number;
  maxTradesPerDay:number;
  maxSpreadBps:number;
  minimumBookDepthUsd:number;
  leverage:1;
  symbols:readonly HelixPaperSymbol[];
  direction:HelixDirectionFilter;
  paperOnly:true;
  enabledOnServer:false;
  savedToAccount:false;
};
export type HelixRiskAssessment={
  accepted:boolean;
  reason:"PREVIEW_ONLY"|"INVALID_RISK_MANDATE"|"RISK_EXCEEDS_PROFILE"|"INVALID_CAPITAL_OR_STOP";
  mandate:HelixRiskMandate|null;
  estimated:{
    equityUsd:number;
    chosenStopDistancePct:number;
    riskBudgetUsd:number;
    maxNotionalUsd:number;
    estimatedLossAtPlannedStopUsd:number;
    dailyCircuitBreakerUsd:number;
    peakDrawdownCircuitBreakerUsd:number;
  }|null;
  lossIsGuaranteed:false;
  liveOrdersAllowed:false;
  operatorOverrideAllowed:false;
};
const safeNum=(x:unknown):x is number=>
  typeof x==="number"&&Number.isFinite(x);
const invalid=(reason:HelixRiskAssessment["reason"]):HelixRiskAssessment=>({
  accepted:false,reason,mandate:null,estimated:null,
  lossIsGuaranteed:false,liveOrdersAllowed:false,operatorOverrideAllowed:false,
});
const modeNames=Object.keys(HELIX_RISK_PRESETS) as HelixRiskMode[];
export function createHelixRiskSelection(mode:HelixRiskMode):HelixRiskSelection{
  const preset=HELIX_RISK_PRESETS[mode];
  if(!preset)throw new Error("INVALID_HELIX_PROFILE");
  return {mode,riskPerTradePct:preset.maxRiskPerTradePct,
    dailyStopPct:preset.maxDailyStopPct,
    grossExposurePct:preset.maxGrossExposurePct,
    symbols:["BTC","ETH","SOL"],direction:"BOTH"};
}
export function assessHelixRiskMandate(
  selection:unknown,equityUsd:unknown,plannedStopDistancePct:unknown,
):HelixRiskAssessment{
  if(!selection||typeof selection!=="object"||Array.isArray(selection))
    return invalid("INVALID_RISK_MANDATE");
  const s=selection as Record<string,unknown>;
  if(typeof s["mode"]!=="string"||
     !modeNames.includes(s["mode"] as HelixRiskMode))
    return invalid("INVALID_RISK_MANDATE");
  const preset=HELIX_RISK_PRESETS[s["mode"] as HelixRiskMode];
  const risk=s["riskPerTradePct"],daily=s["dailyStopPct"],
    exposure=s["grossExposurePct"];
  if(!safeNum(risk)||!safeNum(daily)||!safeNum(exposure)||
    !Array.isArray(s["symbols"])||
    s["symbols"].length===0||s["symbols"].length>3||
    new Set(s["symbols"]).size!==s["symbols"].length||
    s["symbols"].some((x:unknown)=>!["BTC","ETH","SOL"].includes(String(x)))||
    !["BOTH","LONG_ONLY","SHORT_ONLY"].includes(String(s["direction"])))
    return invalid("INVALID_RISK_MANDATE");
  if(risk<0.01||daily<0.1||exposure<1||
    risk>preset.maxRiskPerTradePct||
    daily>preset.maxDailyStopPct||
    exposure>preset.maxGrossExposurePct||
    risk>HELIX_RISK_HARD_CEILINGS.perTradePct||
    daily>HELIX_RISK_HARD_CEILINGS.dailyStopPct||
    exposure>HELIX_RISK_HARD_CEILINGS.grossExposurePct)
    return invalid("RISK_EXCEEDS_PROFILE");
  if(!safeNum(equityUsd)||equityUsd<100||equityUsd>1_000_000_000||
     !safeNum(plannedStopDistancePct)||plannedStopDistancePct<0.1||
     plannedStopDistancePct>20)
    return invalid("INVALID_CAPITAL_OR_STOP");

  const riskBudgetUsd=equityUsd*risk/100;
  const modeledFraction=(plannedStopDistancePct/100)+
    HELIX_RISK_HARD_CEILINGS.modeledRoundTripExecutionBps/10_000;
  const maxNotionalUsd=Math.min(equityUsd*exposure/100,
    riskBudgetUsd/modeledFraction);
  const estimatedLossAtPlannedStopUsd=maxNotionalUsd*modeledFraction;
  const mandate:HelixRiskMandate={
    mode:preset.id,riskPerTradePct:risk,dailyStopPct:daily,
    grossExposurePct:exposure,peakDrawdownPct:preset.maxPeakDrawdownPct,
    maximumHoldingHours:preset.maxHoldingHours,
    maxTradesPerDay:preset.maxTradesPerDay,maxSpreadBps:preset.maxSpreadBps,
    minimumBookDepthUsd:preset.minBookDepthUsd,leverage:1,
    symbols:[...(s["symbols"] as HelixPaperSymbol[])],
    direction:s["direction"] as HelixDirectionFilter,
    paperOnly:true,enabledOnServer:false,savedToAccount:false,
  };
  return {accepted:true,reason:"PREVIEW_ONLY",mandate,
    estimated:{
      equityUsd,chosenStopDistancePct:plannedStopDistancePct,
      riskBudgetUsd,maxNotionalUsd,
      estimatedLossAtPlannedStopUsd,
      dailyCircuitBreakerUsd:equityUsd*daily/100,
      peakDrawdownCircuitBreakerUsd:equityUsd*preset.maxPeakDrawdownPct/100,
    },
    lossIsGuaranteed:false,liveOrdersAllowed:false,operatorOverrideAllowed:false,
  };
}
