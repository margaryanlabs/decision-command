import {energyHistory,ENERGY_SERIES,type EnergySymbol} from "./veto-council-energy.ts";
import {projectFinancialContext} from "./veto-financial-context.ts";
import {researchCommodity} from "./veto-commodity-research.ts";
import type {ResearchInstrument} from "./veto-global-instrument-registry";

// Called with a server-owned capture and hash. No historical replay or archive persistence.
export function projectCurrentEnergy(instrument:ResearchInstrument,csv:string,capturedMs:number,receiptId:string,now:number){
 const symbol=instrument?.symbol as EnergySymbol;
 if(!Object.hasOwn(ENERGY_SERIES,symbol)||instrument.kind!=="commodity_reference"||instrument.id!=="commodity_reference:"+symbol||
  !Number.isSafeInteger(capturedMs)||capturedMs<1e12||!Number.isSafeInteger(now)||now>4102444800000||now<capturedMs||now-capturedMs>900000||!/^[a-f0-9]{64}$/.test(receiptId))return null;
 const rows=energyHistory(csv,symbol,capturedMs),last=rows?.at(-1);
 if(!last)return null;
 const context=projectFinancialContext(instrument,now,{instrumentId:instrument.id,source:"EIA_FRED",evidenceId:receiptId,observedMs:last.time,availableMs:capturedMs,interval:null,observationKind:"REFERENCE"},{source:"EIA_FRED",allowed:true,maxAgeMs:14*86400000});
 const result=researchCommodity(context,{instrumentId:instrument.id,receiptId,source:"EIA_FRED",observedMs:last.time,availableMs:capturedMs,csv});
 if(result.state!=="OBSERVED"||!result.spot||result.receiptId!==receiptId)return null;
 return {version:"financial-energy-research-v1",task:"COMMODITY_RESEARCH",symbol,instrumentId:instrument.id,source:"EIA_FRED",captureMs:capturedMs,receiptId,archiveState:"NOT_PERSISTED",priceBasis:result.priceBasis,spot:result.spot,fundamentals:result.fundamentals,futuresCurve:null,authorizesTrade:false};
}
