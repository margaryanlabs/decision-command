import {councilSourceClock} from "./veto-council-source-clock.ts";
import {selectCouncilAnnual} from "./veto-council-sec-selection.ts";
/** A bounded, issuer-verified projection of annual SEC facts for the research council. */
import type {AnnualStatement} from "./veto-invest-filings.ts";
type IssuerResult={ok:true;issuer:{symbol:string;cik:number};statements:AnnualStatement[];retrievedAt:number}|{ok:false};
const ids=["SEC_REVENUE","SEC_OP_MARGIN","SEC_FCF_MARGIN"] as const;
type Id=typeof ids[number];
type Receipt={id:Id;status:"OBSERVED"|"UNAVAILABLE";source:"SEC EDGAR";sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
const empty=(id:Id):Receipt=>({id,status:"UNAVAILABLE",source:"SEC EDGAR",sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null});
export function councilSecReceipts(result:IssuerResult|null,symbol:string,now:number):Receipt[]{
  const blank=ids.map(empty);
  if(!Number.isSafeInteger(now)||now<=0||!result?.ok||result.issuer.symbol!==symbol||!Number.isSafeInteger(result.issuer.cik)||result.issuer.cik<=0)return blank;
  const sourceClock=councilSourceClock(result.retrievedAt,now,3600000);
  if(sourceClock===null)return blank;
  const today=sourceClock.slice(0,10);
  const report=selectCouncilAnnual(result.statements,result.issuer.cik,today);
  if(!report)return blank;
  const rev=report.values.revenue;
  const finite=(n:number|null):n is number=>n!==null&&Number.isFinite(n);
  const margin=(n:number|null)=>finite(n)&&finite(rev)&&rev>0?n/rev*100:null;
  const values=[finite(rev)&&rev>0?rev:null,margin(report.values.operatingIncome),margin(report.freeCashFlow)];
  return ids.map((id,i)=>{
    const value=values[i];
    if(value===undefined||!finite(value))return empty(id);
    return {id,status:"OBSERVED",source:"SEC EDGAR",sourceUrl:report.filingUrl,period:report.end,retrievedAt:sourceClock,value,unit:i===0?"USD revenue":"% margin",detail:symbol+" · "+report.filed};
  });
}
