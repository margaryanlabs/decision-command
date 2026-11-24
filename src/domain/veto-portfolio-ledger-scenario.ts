/** Seed hypothetical invested-sleeve scenarios from reconciled, same-date USD marks only. */
export type LedgerScenarioSource={base:string;asOf:string;cash:number;netAssetValue:number|null;missingMarks:number;positions:readonly {id:string;marketValue:number|null;markDate:string|null}[]};
export type LedgerScenarioSeed={asOf:string;excludedCash:number;rows:{symbol:string;baseUsd:string;proposedUsd:string;shockPct:string}[]};
export function ledgerScenarioSeed(report:LedgerScenarioSource,listings:readonly {id:string;symbol:string}[]):LedgerScenarioSeed|null{
  if(report.base!=="USD"||report.missingMarks!==0||!report.positions.length||report.positions.length>30||!Number.isFinite(report.cash)||report.cash<0||report.netAssetValue===null||!Number.isFinite(report.netAssetValue)||report.netAssetValue<=0)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(report.asOf)||!Number.isFinite(Date.parse(report.asOf))||new Date(report.asOf).toISOString().slice(0,10)!==report.asOf)return null;
  const ids=new Set<string>(),symbols=new Set<string>(),rows:LedgerScenarioSeed["rows"]=[];
  let invested=0;
  for(const position of report.positions){
    const listing=listings.find(x=>x.id===position.id),value=position.marketValue;
    if(!listing||!listing.symbol||ids.has(position.id)||symbols.has(listing.symbol)||position.markDate!==report.asOf||value===null||!Number.isFinite(value)||value<0)return null;
    ids.add(position.id);symbols.add(listing.symbol);invested+=value;
    rows.push({symbol:listing.symbol,baseUsd:String(value),proposedUsd:String(value),shockPct:""});
  }
  if(!Number.isFinite(invested)||invested<=0||Math.abs(invested+report.cash-report.netAssetValue)>0.005)return null;
  return {asOf:report.asOf,excludedCash:report.cash,rows};
}
