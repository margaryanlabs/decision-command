/** Additive hypothetical P&L attribution, not statistical risk or execution authority. */
export type StressImpact={instrumentId:string;baseImpactUsd:number;proposedImpactUsd:number};
export function stressAttribution(rows:readonly StressImpact[],baseNav:number,proposedNav:number){
  if(rows.length>30||![baseNav,proposedNav].every(n=>Number.isFinite(n)&&n>0))return null;
  const seen=new Set<string>();
  for(const row of rows){
    if(!row.instrumentId||seen.has(row.instrumentId)||![row.baseImpactUsd,row.proposedImpactUsd].every(Number.isFinite))return null;
    seen.add(row.instrumentId);
  }
  const summarize=(key:"baseImpactUsd"|"proposedImpactUsd",nav:number)=>{
    const grossLossUsd=rows.reduce((n,r)=>n+Math.max(0,-r[key]),0);
    const grossGainUsd=rows.reduce((n,r)=>n+Math.max(0,r[key]),0);
    const netUsd=grossGainUsd-grossLossUsd,returnPct=netUsd/nav*100;
    if(![grossLossUsd,grossGainUsd,netUsd,returnPct].every(Number.isFinite)||grossLossUsd>nav+0.005)return null;
    return {grossLossUsd,grossGainUsd,netUsd,returnPct};
  };
  const base=summarize("baseImpactUsd",baseNav),proposed=summarize("proposedImpactUsd",proposedNav);
  if(!base||!proposed)return null;
  const contributions=rows.map(row=>{
    const basePctPoints=row.baseImpactUsd/baseNav*100,proposedPctPoints=row.proposedImpactUsd/proposedNav*100;
    return {...row,basePctPoints,proposedPctPoints,changePctPoints:proposedPctPoints-basePctPoints,
      proposedGrossLossSharePct:proposed.grossLossUsd>0?Math.max(0,-row.proposedImpactUsd)/proposed.grossLossUsd*100:null};
  });
  if(contributions.some(r=>![r.basePctPoints,r.proposedPctPoints,r.changePctPoints].every(Number.isFinite)))return null;
  contributions.sort((a,b)=>a.proposedPctPoints-b.proposedPctPoints||a.instrumentId.localeCompare(b.instrumentId));
  return {base,proposed,contributions,authorizesTrade:false as const};
}
