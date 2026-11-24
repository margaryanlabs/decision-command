/** Top-level allocation and direct issuer sectors. No fund holdings look-through. */
export type ExposurePosition={instrumentId:string;kind:string;sector:string|null;baseUsd:number;proposedUsd:number};
export type ExposureCash={baseUsd:number;proposedUsd:number};
const valid=(n:number)=>Number.isFinite(n)&&n>=0;
const sectorGroups:Readonly<Record<string,string>>={Technology:"technology",Semiconductors:"technology",Software:"technology","Consumer discretionary":"consumer_discretionary","Consumer staples":"consumer_staples","Communication services":"communication",Financials:"financials",Energy:"energy","Health care":"health_care"};
function classify(row:ExposurePosition){
  if(row.kind==="equity"||row.kind==="depositary_receipt")return {kind:"direct_equity",sector:Object.hasOwn(sectorGroups,row.sector??"")?sectorGroups[row.sector??""]!:"unknown_direct"};
  if(row.kind==="etf")return {kind:"etf",sector:"fund_unresolved"};
  if(row.kind==="exchange_traded_product")return {kind:"etp",sector:"fund_unresolved"};
  return {kind:"other",sector:"other_unresolved"};
}
export function portfolioExposure(rows:readonly ExposurePosition[],cash:ExposureCash){
  if(rows.length>30||!valid(cash.baseUsd)||!valid(cash.proposedUsd))return null;
  const ids=new Set<string>();
  for(const r of rows){if(!r.instrumentId||ids.has(r.instrumentId)||!valid(r.baseUsd)||!valid(r.proposedUsd))return null;ids.add(r.instrumentId);}
  const totals={base:cash.baseUsd+rows.reduce((n,r)=>n+r.baseUsd,0),proposed:cash.proposedUsd+rows.reduce((n,r)=>n+r.proposedUsd,0)};
  if(!Number.isFinite(totals.base)||!Number.isFinite(totals.proposed)||totals.base<=0||totals.proposed<=0)return null;
  type Group={id:string;baseUsd:number;proposedUsd:number};
  const kinds=new Map<string,Group>(),sectors=new Map<string,Group>();
  function add(map:Map<string,Group>,id:string,baseUsd:number,proposedUsd:number){const r=map.get(id)??{id,baseUsd:0,proposedUsd:0};r.baseUsd+=baseUsd;r.proposedUsd+=proposedUsd;map.set(id,r);}
  add(kinds,"cash",cash.baseUsd,cash.proposedUsd);add(sectors,"cash",cash.baseUsd,cash.proposedUsd);
  for(const row of rows){const c=classify(row);add(kinds,c.kind,row.baseUsd,row.proposedUsd);add(sectors,c.sector,row.baseUsd,row.proposedUsd);}
  const project=(map:Map<string,Group>)=>[...map.values()].filter(g=>g.baseUsd>0||g.proposedUsd>0).map(g=>({...g,basePct:g.baseUsd/totals.base*100,proposedPct:g.proposedUsd/totals.proposed*100})).sort((a,b)=>b.proposedPct-a.proposedPct||a.id.localeCompare(b.id));
  const directUnknown=new Set(["fund_unresolved","unknown_direct","other_unresolved"]);
  const sectorCoverage=(key:"baseUsd"|"proposedUsd",total:number)=>100-[...sectors.values()].filter(g=>directUnknown.has(g.id)).reduce((n,g)=>n+g[key]/total*100,0);
  return {totals,kinds:project(kinds),sectors:project(sectors),coveragePct:{base:sectorCoverage("baseUsd",totals.base),proposed:sectorCoverage("proposedUsd",totals.proposed)},authorizesTrade:false as const};
}
