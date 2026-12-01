import {ENERGY_SERIES,energyReceipts,type EnergySymbol} from "./veto-council-energy.ts";
import {parseEnergyMarketReadout,type EnergyMarketReadout} from "./veto-energy-market-readout.ts";
import type {FinancialContextV1} from "./veto-financial-context";

/** Reuse the official EIA/FRED spot series. Trusted archived CSV only;
 * acquisition, raw hash verification and rights admission remain upstream.
 * No futures substitution, inventory estimates, or causal forecasts.
 */
type Archive={instrumentId:string;receiptId:string;source:"EIA_FRED";observedMs:number;availableMs:number;csv:string};
type Reason="NONE"|"INVALID_SCOPE"|"UNSUPPORTED_REFERENCE"|"MISSING_EVIDENCE"|"UNVERIFIED_RECEIPT"|"INVALID_SERIES";
export type CommodityResearch={version:"commodity-research-v1";state:"OBSERVED"|"UNAVAILABLE";reason:Reason;
 instrumentId:string|null;cutoffMs:number|null;receiptId:string|null;spot:EnergyMarketReadout|null;
 priceBasis:"EIA_HISTORICAL_SPOT";fundamentals:{inventory:null;production:null;consumption:null;state:"UNAVAILABLE"};
 futuresCurve:null;authorizesTrade:false};
function energySymbol(s:unknown):s is EnergySymbol{return typeof s==="string"&&Object.hasOwn(ENERGY_SERIES,s);}
export function researchCommodity(context:FinancialContextV1,archive:Archive|null):CommodityResearch{
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&
  (context.instrument?.kind==="commodity_reference"||context.instrument?.kind==="spot_reference")&&
  typeof context.instrument.id==="string"&&context.instrument.id.length>0&&
  Number.isSafeInteger(context.cutoffMs)&&context.cutoffMs>0&&context.cutoffMs<=4102444800000;
 const blank:CommodityResearch={version:"commodity-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",
  instrumentId:valid?context.instrument.id:null,cutoffMs:valid?context.cutoffMs:null,receiptId:null,spot:null,
  priceBasis:"EIA_HISTORICAL_SPOT",fundamentals:{inventory:null,production:null,consumption:null,state:"UNAVAILABLE"},
  futuresCurve:null,authorizesTrade:false};
 if(!valid)return blank;
 const symbol=context.instrument.symbol;
 if(!energySymbol(symbol)||context.instrument.kind!=="commodity_reference"||context.instrument.id!=="commodity_reference:"+symbol)
  return {...blank,reason:"UNSUPPORTED_REFERENCE"};
 if(!archive)return {...blank,reason:"MISSING_EVIDENCE"};
 const obs=context.observation;
 if(context.dataState!=="OBSERVED"||obs?.observationKind!=="REFERENCE"||obs.interval!==null||obs.source!=="EIA_FRED"||
  obs.instrumentId!==context.instrument.id||archive.instrumentId!==context.instrument.id||archive.source!==obs.source||
  typeof archive.receiptId!=="string"||!/^[a-f0-9]{64}$/.test(archive.receiptId)||archive.receiptId!==obs.evidenceId||
  archive.availableMs!==obs.availableMs||archive.observedMs!==obs.observedMs||
  !Number.isSafeInteger(archive.availableMs)||!Number.isSafeInteger(archive.observedMs)||archive.observedMs<=0||
  archive.availableMs<archive.observedMs||archive.availableMs>context.cutoffMs)
  return {...blank,reason:"UNVERIFIED_RECEIPT"};
 if(typeof archive.csv!=="string")return {...blank,reason:"INVALID_SERIES"};
 const receipts=energyReceipts(archive.csv,symbol,archive.availableMs);
 const spot=parseEnergyMarketReadout({ok:true,symbol,receipts},symbol,context.cutoffMs);
 if(!spot||Date.parse(spot.date+"T00:00:00Z")!==archive.observedMs||Date.parse(spot.retrievedAt)!==archive.availableMs)
  return {...blank,reason:"INVALID_SERIES"};
 return {...blank,state:"OBSERVED",reason:"NONE",receiptId:archive.receiptId,spot};
}
