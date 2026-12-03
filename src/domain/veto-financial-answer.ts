// Presentation boundary for trusted, server-acquired current adapter results.
// This does not authenticate a source, infer causality, or grant data rights.
import {validNvidiaEndMarketEvidence, type NvidiaEndMarketEvidence} from "./veto-nvidia-end-market.ts";
import {validNvidiaMarginEvidence} from "./veto-nvidia-margin-reconciliation.ts";

type Scope={task:string;symbol:string|null;instrumentId:string|null};
type FilingEvidence=Pick<NvidiaEndMarketEvidence,"receiptId"|"sourceUrl"|"acceptedMs"|"captureMs"|"accession"|"filed"|"rawSha256">;
type Fact={metric:string;value:number;unit:string;window:string;filingEvidence?:FilingEvidence};
const rec=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const stamp=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const day=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function buildFinancialAnswer(scope:Scope,raw:unknown,now:number){
 const r=rec(raw),cap=r?.["captureMs"],receipt=r?.["receiptId"],source=r?.["source"];
 if(!r||!stamp(now)||!stamp(cap)||cap>now||typeof receipt!=="string"||!/^[a-f0-9]{64}$/.test(receipt)||r["task"]!==scope.task||r["archiveState"]!=="NOT_PERSISTED"||r["authorizesTrade"]!==false)return null;
 const treasury=scope.task==="TREASURY_CURVE";
 if(treasury?(scope.symbol!==null||scope.instrumentId!==null||r["scope"]!=="US_TREASURY_CURRENT"):(typeof scope.symbol!=="string"||typeof scope.instrumentId!=="string"||r["symbol"]!==scope.symbol||r["instrumentId"]!==scope.instrumentId))return null;
 const facts:Fact[]=[],missing:string[]=[];
 function add(metric:string,value:unknown,unit:string,window:string,required=false){
  if(!finite(value)){if(required||value!==null)throw Error("INVALID_VALUE");missing.push(metric);return;}
  facts.push({metric,value,unit,window});
 }
 let period:Record<string,string>,basis:string,sourceUrl:string,maxAge:number;
 try{
  switch(scope.task){
  case "COMPANY_FUNDAMENTALS":case "EARNINGS":{
   const a=rec(r["actuals"]),annual=scope.task==="COMPANY_FUNDAMENTALS",frequency=annual?"ANNUAL":"QUARTER";
   const start=r["start"],end=r["end"],filed=r["filed"],accession=r["accession"];
   if(r["version"]!=="financial-sec-research-v1"||source!=="SEC_EDGAR"||r["currency"]!=="USD"||r["consensusAvailable"]!==false||r["period"]!==frequency||!a||!day(start)||!day(end)||!day(filed)||start>end||end>filed||filed>=new Date(cap).toISOString().slice(0,10)||typeof accession!=="string"||!/^\d{10}-\d{2}-\d{6}$/.test(accession)||!finite(a["revenueUsd"])||a["revenueUsd"]<=0)return null;
   period={kind:"FILING",frequency,start,end,filed,accession};basis="REPORTED_ACTUALS";sourceUrl="https://www.sec.gov/edgar/search/";maxAge=3600000;
   add("REVENUE",a["revenueUsd"],"USD",frequency,true);add("NET_INCOME",a["netIncomeUsd"],"USD",frequency);
   if(annual)add("FREE_CASH_FLOW",a["freeCashFlowUsd"],"USD",frequency);
   else{
    add("DILUTED_EPS",a["dilutedEpsUsd"],"USD_PER_SHARE",frequency);
    add("REVENUE_YOY",a["revenueYoy"],"FRACTION","YEAR_OVER_YEAR");
    add("GROSS_MARGIN_GAAP",a["grossMarginGaap"]??null,"FRACTION",frequency);
    if(scope.symbol==="NVDA"){
     const detail=r["nvidiaEndMarkets"];
     if(validNvidiaEndMarketEvidence(detail,{accession,end,filed,revenueUsd:a["revenueUsd"]},now)){
      const {current,prior,receiptId,sourceUrl,acceptedMs,captureMs,rawSha256,filed}=detail;
      const filingEvidence={receiptId,sourceUrl,acceptedMs,captureMs,accession,filed,rawSha256};
      facts.push(
       {metric:"DATA_CENTER_REVENUE",value:current.dataCenterRevenueUsd,unit:"USD",window:"QUARTER",filingEvidence},
       {metric:"DATA_CENTER_REVENUE",value:prior.dataCenterRevenueUsd,unit:"USD",window:"YEAR_AGO_QUARTER",filingEvidence},
       {metric:"DATA_CENTER_COMPUTE_REVENUE",value:current.computeRevenueUsd,unit:"USD",window:"QUARTER",filingEvidence},
       {metric:"DATA_CENTER_NETWORKING_REVENUE",value:current.networkingRevenueUsd,unit:"USD",window:"QUARTER",filingEvidence},
       {metric:"DATA_CENTER_REVENUE_YOY",value:current.dataCenterRevenueUsd/prior.dataCenterRevenueUsd-1,
        unit:"FRACTION",window:"YEAR_OVER_YEAR",filingEvidence},
      );
     }else missing.push("DATA_CENTER_REVENUE","DATA_CENTER_COMPUTE_REVENUE","DATA_CENTER_NETWORKING_REVENUE");
     const margins=r["nvidiaMargin"];
     const quarter={accession,end,filed,revenueUsd:a["revenueUsd"],
      grossProfitUsd:finite(a["grossProfitUsd"])?a["grossProfitUsd"]:null};
     if(validNvidiaMarginEvidence(margins,quarter,now)){
      const {receiptId,sourceUrl,acceptedMs,captureMs,rawSha256,accession:releaseAccession,filed,h20}=margins;
      const filingEvidence={receiptId,sourceUrl,acceptedMs,captureMs,accession:releaseAccession,filed,rawSha256};
      facts.push(
       {metric:"GROSS_PROFIT_NON_GAAP",value:margins.grossProfitNonGaapUsd,unit:"USD",window:frequency,filingEvidence},
       {metric:"GROSS_MARGIN_NON_GAAP",value:margins.grossMarginNonGaapTenthsPct/1000,
        unit:"FRACTION",window:frequency,filingEvidence},
      );
      if(h20)facts.push(
       {metric:"H20_INVENTORY_AND_PURCHASE_OBLIGATION_CHARGE",value:h20.chargeUsd,unit:"USD",window:frequency,filingEvidence},
       {metric:"GROSS_MARGIN_NON_GAAP_EX_H20",value:h20.grossMarginExH20TenthsPct/1000,
        unit:"FRACTION",window:frequency,filingEvidence},
      );
     }else missing.push("GROSS_MARGIN_NON_GAAP");
    }
   }
   missing.push("CONSENSUS","VALUATION");break;
  }
  case "COMMODITY_RESEARCH":{
   const s=rec(r["spot"]),date=s?.["date"],spec=scope.symbol==="NATGAS"?["USD/MMBtu","DHHNGSP"]:scope.symbol==="WTI"?["USD/barrel","DCOILWTICO"]:scope.symbol==="BRENT"?["USD/barrel","DCOILBRENTEU"]:null;
   if(!spec||r["version"]!=="financial-energy-research-v1"||source!=="EIA_FRED"||r["priceBasis"]!=="EIA_HISTORICAL_SPOT"||!s||s["unit"]!==spec[0]||s["sourceUrl"]!=="https://fred.stlouisfed.org/series/"+spec[1]||!day(date)||Date.parse(date)>cap||now-Date.parse(date)>14*86400000||typeof s["retrievedAt"]!=="string"||Date.parse(s["retrievedAt"])!==cap||r["futuresCurve"]!==null||rec(r["fundamentals"])?.["state"]!=="UNAVAILABLE")return null;
   period={kind:"DAILY_REFERENCE",date};basis="EIA_HISTORICAL_SPOT";sourceUrl="https://fred.stlouisfed.org/series/"+spec[1];maxAge=900000;
   add("SPOT",s["spot"],spec[0]!,"LATEST",true);add("RETURN",s["return20"],"PERCENT","20_OBSERVATION_RETURN");add("RANGE",s["range20"],spec[0]!,"21_OBSERVATION_RANGE");missing.push("FUTURES_CURVE","INVENTORY","PRODUCTION","CONSUMPTION");break;
  }
  case "FX_RESEARCH":{
   const date=r["date"],base=r["baseCurrency"],quote=r["quoteCurrency"];
   if(r["version"]!=="financial-fx-reference-v1"||source!=="ECB_REFERENCE"||r["receiptBasis"]!=="NORMALIZED_CAPTURE"||r["priceBasis"]!=="ECB_DAILY_REFERENCE"||!day(date)||Date.parse(date)>cap||now-Date.parse(date)>7*86400000||typeof base!=="string"||typeof quote!=="string"||!/^[A-Z]{3}$/.test(base)||!/^[A-Z]{3}$/.test(quote)||base===quote||scope.symbol!==base+quote||scope.instrumentId!=="fx:otc:"+base+"-"+quote||!finite(r["rate"])||r["rate"]<=0)return null;
   period={kind:"DAILY_REFERENCE",date};basis="ECB_DAILY_REFERENCE";sourceUrl="https://data.ecb.europa.eu/data/datasets/EXR";maxAge=10800000;
   add("RATE",r["rate"],quote+"_PER_"+base,"LATEST",true);add("RETURN",r["changePct"],"PERCENT","1_OBSERVATION_RETURN");add("RETURN",r["return20Pct"],"PERCENT","20_OBSERVATION_RETURN");missing.push("EXECUTABLE_QUOTE");break;
  }
  case "TREASURY_CURVE":{
   const date=r["date"],two=r["twoYearPct"],ten=r["tenYearPct"],spread=r["spreadBps"];
   if(r["version"]!=="financial-treasury-reference-v1"||source!=="US_TREASURY_PAR"||r["receiptBasis"]!=="NORMALIZED_CAPTURE"||r["basis"]!=="US_TREASURY_PAR_YIELDS"||!day(date)||Date.parse(date)>cap||now-Date.parse(date)>8*86400000||!finite(two)||!finite(ten)||two< -5||ten< -5||two>30||ten>30||spread!==Math.round((ten-two)*10000)/100||r["shape"]!==(spread<0?"INVERTED":spread>0?"POSITIVE":"FLAT"))return null;
   period={kind:"DAILY_REFERENCE",date};basis="US_TREASURY_PAR_YIELDS";sourceUrl="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve";maxAge=5400000;
   add("PAR_YIELD",two,"PERCENT","2Y",true);add("PAR_YIELD",ten,"PERCENT","10Y",true);add("SPREAD_2S10S",spread,"BASIS_POINTS","10Y_MINUS_2Y",true);missing.push("BOND_PRICE","ZERO_COUPON_CURVE");break;
  }
  default:return null;
  }
 }catch{return null;}
 if(now-cap>maxAge||!facts.length)return null;
 return {version:"financial-answer-v1",task:scope.task,symbol:scope.symbol,instrumentId:scope.instrumentId,state:"DESCRIPTIVE_ONLY",cutoffMs:now,evidence:{receiptId:receipt,source,sourceUrl,captureMs:cap,period,basis,archiveState:"NOT_PERSISTED",verification:"SERVER_ADAPTER_REPORTED"},facts,missing,causalAttribution:false,forecast:null,authorizesTrade:false};
}
