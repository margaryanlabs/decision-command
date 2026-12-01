import type { UnifiedAccountSnapshot, UnifiedPosition } from "@/domain/unified-account";

export type ConsolidatedRiskSnapshot = {
  equityUsd: number; availableUsd: number; marginUsedUsd: number; grossExposureUsd: number; netExposureUsd: number;
  marginUtilizationPct: number; grossLeverage: number; venueConcentrationPct: number; largestPositionPct: number;
  longExposureUsd: number; shortExposureUsd: number; unrealizedPnlUsd: number;
  riskLevel: "UNOBSERVED" | "LOW" | "ELEVATED" | "HIGH" | "CRITICAL"; flags: string[];
};
const sum=(v:number[])=>v.reduce((a,b)=>a+b,0);
const signed=(p:UnifiedPosition)=>p.side==="LONG"?Math.abs(p.notionalUsd):-Math.abs(p.notionalUsd);
export function calculateConsolidatedRisk(accounts:UnifiedAccountSnapshot[]):ConsolidatedRiskSnapshot{
 const positions=accounts.flatMap(a=>a.positions); const equityUsd=sum(accounts.map(a=>a.equityUsd)); const availableUsd=sum(accounts.map(a=>a.availableUsd)); const marginUsedUsd=sum(accounts.map(a=>a.marginUsedUsd));
 const grossExposureUsd=sum(positions.map(p=>Math.abs(p.notionalUsd))); const netExposureUsd=sum(positions.map(signed)); const longExposureUsd=sum(positions.filter(p=>p.side==="LONG").map(p=>Math.abs(p.notionalUsd))); const shortExposureUsd=sum(positions.filter(p=>p.side==="SHORT").map(p=>Math.abs(p.notionalUsd))); const unrealizedPnlUsd=sum(positions.map(p=>p.unrealizedPnlUsd));
 const marginUtilizationPct=equityUsd>0?marginUsedUsd/equityUsd*100:0; const grossLeverage=equityUsd>0?grossExposureUsd/equityUsd:0; const venueExposure=accounts.map(a=>sum(a.positions.map(p=>Math.abs(p.notionalUsd)))); const venueConcentrationPct=grossExposureUsd>0?Math.max(0,...venueExposure)/grossExposureUsd*100:0; const largest=positions.length?Math.max(...positions.map(p=>Math.abs(p.notionalUsd))):0; const largestPositionPct=grossExposureUsd>0?largest/grossExposureUsd*100:0;
 const flags:string[]=[]; if(marginUtilizationPct>=70)flags.push("MARGIN_UTILIZATION_CRITICAL");else if(marginUtilizationPct>=50)flags.push("MARGIN_UTILIZATION_HIGH"); if(grossLeverage>=5)flags.push("GROSS_LEVERAGE_CRITICAL");else if(grossLeverage>=3)flags.push("GROSS_LEVERAGE_HIGH"); if(venueConcentrationPct>=70)flags.push("VENUE_CONCENTRATION_HIGH"); if(largestPositionPct>=45)flags.push("POSITION_CONCENTRATION_HIGH"); if(equityUsd>0&&unrealizedPnlUsd/equityUsd<=-.1)flags.push("UNREALIZED_DRAWDOWN_HIGH");
 const critical=flags.some(f=>f.includes("CRITICAL")); const highs=flags.filter(f=>f.includes("HIGH")).length; const riskLevel:ConsolidatedRiskSnapshot["riskLevel"]=accounts.length===0?"UNOBSERVED":critical?"CRITICAL":highs>=2?"HIGH":flags.length?"ELEVATED":"LOW";
 return{equityUsd,availableUsd,marginUsedUsd,grossExposureUsd,netExposureUsd,marginUtilizationPct,grossLeverage,venueConcentrationPct,largestPositionPct,longExposureUsd,shortExposureUsd,unrealizedPnlUsd,riskLevel,flags};
}
