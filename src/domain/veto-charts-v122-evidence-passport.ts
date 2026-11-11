/**
 * VETO V122 / client-side contract for a single authenticated Charts receipt.
 * The server independently verifies source hashes and replays later bars.
 * Client validation is defense-in-depth, never a substitute for owner auth.
 */
export type V122Hypothesis={
  direction:"bullish"|"bearish"|"neutral";
  trigger:number|null;invalidation:number|null;
  lower:number|null;upper:number|null;evidenceIds:string[];
  outcome:{result:string;at:string;observationSha256:string}|null;
};
export type V122OwnerEvidence={
 kind:"VETO_CHART_OWNER_EVIDENCE_V1";
 scope:"OWNER_CHART_PROSPECTIVE_ONLY";
 receiptId:string;symbol:"BTC"|"ETH"|"SOL";
 interval:"5m"|"15m"|"1h"|"4h"|"1d";
 recordedAt:string;observedCloseAt:string;observedPrice:number;
 source:"Hyperliquid/candleSnapshot";
 methodology:"veto-market-memory/1.0";
 horizonBars:12;receiptSha256:string;sourceSha256:string;
 receiptIntegrityVerified:true;
 outcomeState:"PENDING"|"OBSERVED";
 hypotheses:V122Hypothesis[];
 institutionalLink:{state:"NOT_CONNECTED";decisionId:null};
 independentlyAttested:false;tradingReturnsMeasured:false;authorizesTrade:false;
};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const hex=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const date=(s:unknown):s is string=>typeof s==="string"&&
 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s)&&Number.isFinite(Date.parse(s));
const num=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const nullableNum=(n:unknown):n is number|null=>n===null||num(n);
const dirs=["bullish","bearish","neutral"];
const results=["TRIGGERED","TRIGGERED_THEN_INVALIDATED",
 "INVALIDATED_BEFORE_TRIGGER","NOT_TRIGGERED","RANGE_HELD","RANGE_BROKEN","CENSORED"];
const intervals=["5m","15m","1h","4h","1d"];
const steps:Record<string,number>={"5m":300_000,"15m":900_000,
 "1h":3_600_000,"4h":14_400_000,"1d":86_400_000};
export function decodeV122OwnerEvidence(raw:unknown,expectedId:string):V122OwnerEvidence|null{
 if(!object(raw)||raw["kind"]!=="VETO_CHART_OWNER_EVIDENCE_V1"||
    raw["scope"]!=="OWNER_CHART_PROSPECTIVE_ONLY"||
    raw["receiptId"]!==expectedId||
    typeof expectedId!=="string"||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expectedId)||
    !["BTC","ETH","SOL"].includes(String(raw["symbol"]))||
    !intervals.includes(String(raw["interval"]))||
    !date(raw["recordedAt"])||!date(raw["observedCloseAt"])||
    Date.parse(raw["recordedAt"])<=Date.parse(raw["observedCloseAt"])||
    !num(raw["observedPrice"])||
    raw["source"]!=="Hyperliquid/candleSnapshot"||
    raw["methodology"]!=="veto-market-memory/1.0"||
    raw["horizonBars"]!==12||
    !hex(raw["receiptSha256"])||!hex(raw["sourceSha256"])||
    raw["receiptIntegrityVerified"]!==true||
    raw["independentlyAttested"]!==false||
    raw["tradingReturnsMeasured"]!==false||
    raw["authorizesTrade"]!==false||
    !object(raw["institutionalLink"])||
    raw["institutionalLink"]["state"]!=="NOT_CONNECTED"||
    raw["institutionalLink"]["decisionId"]!==null||
    !["PENDING","OBSERVED"].includes(String(raw["outcomeState"]))||
    !Array.isArray(raw["hypotheses"])||
    raw["hypotheses"].length<1||raw["hypotheses"].length>3)
    return null;
 const seen=new Set<string>(),hypotheses:V122Hypothesis[]=[];
 let observed=0;
 for(const item of raw["hypotheses"]){
   if(!object(item)||typeof item["direction"]!=="string"||
     !dirs.includes(item["direction"])||seen.has(item["direction"])||
     !nullableNum(item["trigger"])||!nullableNum(item["invalidation"])||
     !nullableNum(item["lower"])||!nullableNum(item["upper"])||
     !Array.isArray(item["evidenceIds"])||
     item["evidenceIds"].length<1||item["evidenceIds"].length>2||
     item["evidenceIds"].some((id:unknown)=>typeof id!=="string"||!id||id.length>300))
     return null;
   const direction=item["direction"] as V122Hypothesis["direction"];
   seen.add(direction);
   let outcome:V122Hypothesis["outcome"]=null;
   if(item["outcome"]!==null){
      const o=item["outcome"];
      if(!object(o)||typeof o["result"]!=="string"||
        !results.includes(o["result"])||!date(o["at"])||
        !hex(o["observationSha256"]))return null;
      const isRange=o["result"]==="RANGE_HELD"||o["result"]==="RANGE_BROKEN";
      if((direction==="neutral")!==isRange&&o["result"]!=="CENSORED")return null;
      const required=Date.parse(raw["observedCloseAt"])+12*steps[raw["interval"] as string]!;
      if(Date.parse(o["at"])<required)return null;
      observed++;
      outcome={result:o["result"],at:o["at"],
        observationSha256:o["observationSha256"]};
   }
   hypotheses.push({
     direction,trigger:item["trigger"],invalidation:item["invalidation"],
     lower:item["lower"],upper:item["upper"],
     evidenceIds:[...item["evidenceIds"]],outcome,
   });
 }
 if((raw["outcomeState"]==="OBSERVED"&&observed!==hypotheses.length)||
    (raw["outcomeState"]==="PENDING"&&observed!==0))
    return null;
 return {
   kind:"VETO_CHART_OWNER_EVIDENCE_V1",scope:"OWNER_CHART_PROSPECTIVE_ONLY",
   receiptId:expectedId,
   symbol:raw["symbol"] as V122OwnerEvidence["symbol"],
   interval:raw["interval"] as V122OwnerEvidence["interval"],
   recordedAt:raw["recordedAt"],observedCloseAt:raw["observedCloseAt"],
   observedPrice:raw["observedPrice"],
   source:"Hyperliquid/candleSnapshot",methodology:"veto-market-memory/1.0",
   horizonBars:12,receiptSha256:raw["receiptSha256"],sourceSha256:raw["sourceSha256"],
   receiptIntegrityVerified:true,
   outcomeState:raw["outcomeState"] as "PENDING"|"OBSERVED",
   hypotheses,institutionalLink:{state:"NOT_CONNECTED",decisionId:null},
   independentlyAttested:false,tradingReturnsMeasured:false,authorizesTrade:false,
 };
}
