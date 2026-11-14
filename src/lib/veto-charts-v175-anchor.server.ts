/**
 * V175 server-only HMAC prospective anchor.
 *
 * The signed reference MUST be issued from freshly observed Charts SSR
 * candles, not a browser-supplied price. The seal can later be verified
 * without trusting a user's re-uploaded price or local history.
 *
 * HMAC proves the Charts server stamped the input, NOT source-exchange
 * authenticity, sample completeness, profitability, Paper trades, or
 * immutable server storage. Key rotation invalidates old local files.
 */
import "@tanstack/react-start/server-only";
import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {evaluateV168Strategy,type V168ResearchInput} from "../domain/veto-charts-v168-strategy-research.ts";
import type {V172ServerResearchView} from "../domain/veto-charts-v172-server-research.ts";
import {
 V175_ANCHOR_KIND,V175_ANCHOR_VERSION,V175_ANCHOR_LIFETIME_MS,
 V175_FOUR_HOURS,type V175ServerAnchor,type V175Instrument,type V175ResearchStatus,
} from "../domain/veto-charts-v175-server-price-path.ts";

const digest=(data:string)=>createHash("sha256").update(data,"utf8").digest("hex");
const hmac=(key:Buffer,data:string)=>createHmac("sha256",key).update(data,"utf8").digest("hex");
const getKey=():Buffer|null=>{
 const hex=process.env["VETO_CHARTS_V175_ANCHOR_KEY_HEX"];
 return typeof hex==="string"&&/^[a-f0-9]{64}$/i.test(hex)
   ?Buffer.from(hex,"hex"):null;
};
const uuid=(x:unknown):x is string=>typeof x==="string"&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const ms=(x:unknown):x is number=>typeof x==="number"&&
 Number.isSafeInteger(x)&&x>0;
const positive=(x:unknown):x is number=>
 typeof x==="number"&&Number.isFinite(x)&&x>0;
const hexDigest=(x:unknown):x is string=>
 typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const researchStatus=(s:unknown):s is V175ResearchStatus=>
 s==="NO_TRADE"||s==="RESEARCH_CANDIDATE";
const signedReason=(s:unknown):s is string=>
 typeof s==="string"&&s.length>=3&&s.length<=80&&/^[A-Z_]+$/.test(s);
const supported=(s:unknown):s is V175Instrument=>
 s==="HYPERLIQUID:PERP:BTC"||s==="HYPERLIQUID:PERP:ETH";

type AnchorBody=Omit<V175ServerAnchor,"signature">;
const idless=(b:Omit<AnchorBody,"anchorId">)=>({...b});
function anchoredBody(b:Omit<AnchorBody,"anchorId">):AnchorBody{
 const anchorId="v175-"+digest(JSON.stringify(idless(b)));
 return {...b,anchorId};
}
function payloadForSignature(body:AnchorBody):string{
 // Fixed key order makes serialization reproducible after JSON export.
 const {anchorId,kind,version,keyId,issuedAtMs,expiresAtMs,ownerTag,
   instrumentId,decisionAsOfMs,referenceClosedAtMs,referenceClose,
   dailyFetchedAtMs,fourHourFetchedAtMs,sourceSha256,protocolsSha256,
   adaptiveTrendStatus,adaptiveTrendReason,
   confirmedBreakoutStatus,confirmedBreakoutReason,
   provenance,storedInOwnerLedger,hasPaperLink,paperRunId,realizedPnlUsd,
   authorizesPaperOrder,authorizesLiveOrder}=body;
 return JSON.stringify({kind,version,keyId,issuedAtMs,expiresAtMs,ownerTag,
   instrumentId,decisionAsOfMs,referenceClosedAtMs,referenceClose,
   dailyFetchedAtMs,fourHourFetchedAtMs,sourceSha256,protocolsSha256,
   adaptiveTrendStatus,adaptiveTrendReason,
   confirmedBreakoutStatus,confirmedBreakoutReason,
   provenance,storedInOwnerLedger,hasPaperLink,paperRunId,realizedPnlUsd,
   authorizesPaperOrder,authorizesLiveOrder,anchorId});
}
// 22 signed payload fields + the detached signature; strict against extras.
const FIELDS=Object.freeze([
 "kind","version","keyId","issuedAtMs","expiresAtMs","ownerTag",
 "instrumentId","decisionAsOfMs","referenceClosedAtMs","referenceClose",
 "dailyFetchedAtMs","fourHourFetchedAtMs","sourceSha256","protocolsSha256",
 "adaptiveTrendStatus","adaptiveTrendReason",
 "confirmedBreakoutStatus","confirmedBreakoutReason",
 "provenance","storedInOwnerLedger","hasPaperLink","paperRunId",
 "realizedPnlUsd","authorizesPaperOrder","authorizesLiveOrder",
 "anchorId","signature",
] as const);

export function issueV175OwnerProspectiveAnchor(
 ownerId:string,input:V168ResearchInput,view:V172ServerResearchView,
 nowMs=Date.now(),
):V175ServerAnchor|null{
 const key=getKey();
 if(!key||!uuid(ownerId)||!ms(nowMs)||view.status!=="READ_ONLY"||
    !supported(view.instrumentId)||
    view.source!=="HYPERLIQUID_PUBLIC_CANDLES"||
    view.reason!=="SERVER_SOURCE_VERIFIED_STRUCTURALLY"||
    view.ownerAuthenticatedByChartsServer!==true||
    view.sourceTrust!=="SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED"||
    view.persistedToOwnerLedger!==false||
    view.linkedPaperRunId!==null||view.attributablePaperPnlUsd!==null||
    view.authorizesPaperOrder!==false||view.authorizesLiveOrder!==false||
    !view.observations||view.protocols.length!==2||
    input.costs!==undefined||
    !supported(input.instrumentId)||input.instrumentId!==view.instrumentId||
    input.source.instrumentId!==view.instrumentId||
    input.symbol!==(view.instrumentId.endsWith(":BTC")?"BTC":"ETH")||
    input.source.verifiedClosedBars!==true||
    !ms(input.asOf)||input.asOf>nowMs||
    nowMs-input.asOf>120_000||
    !ms(input.source.dailyFetchedAt)||!ms(input.source.fourHourFetchedAt)||
    input.source.dailyFetchedAt>input.asOf||
    input.source.fourHourFetchedAt>input.asOf||
    view.observations.dailySourceFetchedAt!==input.source.dailyFetchedAt||
    view.observations.fourHourSourceFetchedAt!==input.source.fourHourFetchedAt||
    input.fourHour.length!==view.observations.fourHourClosedBars||
    input.daily.length!==view.observations.dailyClosedBars||
    input.fourHour.length<60||
    input.source.observedAt!==Math.max(
      input.source.dailyFetchedAt,input.source.fourHourFetchedAt))
  return null;
 try{
  const last=input.fourHour.at(-1);
  if(!last)return null;
  const referenceClosedAtMs=last.openTime+V175_FOUR_HOURS;
  if(!ms(referenceClosedAtMs)||
     referenceClosedAtMs%V175_FOUR_HOURS!==0||
     referenceClosedAtMs>input.asOf||
     !positive(last?.close)||
     !view.protocols.every((p,i)=>
       p.protocol===(i===0?"ADAPTIVE_TREND":"CONFIRMED_BREAKOUT")&&
       p.status!=="WITHHELD"&&p.version==="V168_RESEARCH_1"&&
       p.instrumentId===view.instrumentId&&
       p.asOf===input.asOf&&p.fourHourClosedAt===referenceClosedAtMs&&
       p.observationClose===last.close&&
       p.authorizesPaperOrder===false&&p.authorizesLiveOrder===false))
    return null;
  // Independently recompute both protocols from the original server bars.
  // No altered candidate status or off-venue source may enter the signature.
  const recalculated=[
    evaluateV168Strategy(input,"ADAPTIVE_TREND"),
    evaluateV168Strategy(input,"CONFIRMED_BREAKOUT"),
  ];
  if(recalculated.some(x=>x.status==="WITHHELD"||
      x.authorizesPaperOrder!==false||x.authorizesLiveOrder!==false||
      x.independentEdgeValidated!==false||x.modeledPnlUsd!==null))
    return null;
  const projections=recalculated.map(x=>({
    protocol:x.protocol,version:x.version,status:x.status,reason:x.reason,
    regime:x.regime,instrumentId:x.instrumentId,asOf:x.asOf,
    dailyClosedAt:x.dailyClosedAt,fourHourClosedAt:x.fourHourClosedAt,
    dailySma200:x.dailySma200,fourHourAtr14:x.fourHourAtr14,
    observationClose:x.observationClose,
    invalidationReference:x.invalidationReference,
    authorizesPaperOrder:false,authorizesLiveOrder:false,
    independentlyValidated:false,attributablePaperPnlUsd:null,
  }));
  if(JSON.stringify(projections)!==JSON.stringify(view.protocols))
    return null;
  const trend=projections[0];
  const breakout=projections[1];
  if(!trend||!breakout||!researchStatus(trend.status)||
     !researchStatus(breakout.status)||
     !signedReason(trend.reason)||!signedReason(breakout.reason))return null;
  const body=anchoredBody({
   kind:V175_ANCHOR_KIND,version:V175_ANCHOR_VERSION,
   keyId:"V175_QA_1",issuedAtMs:nowMs,
   expiresAtMs:nowMs+V175_ANCHOR_LIFETIME_MS,
   ownerTag:hmac(key,"v175-owner:"+ownerId.toLowerCase()),
   instrumentId:view.instrumentId,
   decisionAsOfMs:input.asOf,referenceClosedAtMs,
   referenceClose:last.close,
   dailyFetchedAtMs:input.source.dailyFetchedAt,
   fourHourFetchedAtMs:input.source.fourHourFetchedAt,
   sourceSha256:digest(JSON.stringify(input)),
   protocolsSha256:digest(JSON.stringify(view.protocols)),
   adaptiveTrendStatus:trend.status,adaptiveTrendReason:trend.reason,
   confirmedBreakoutStatus:breakout.status,
   confirmedBreakoutReason:breakout.reason,
   provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
   storedInOwnerLedger:false,hasPaperLink:false,paperRunId:null,
   realizedPnlUsd:null,authorizesPaperOrder:false,authorizesLiveOrder:false,
  });
  const signature=hmac(key,"VETO_CHARTS_V175_ANCHOR:"+payloadForSignature(body));
  return {...body,signature};
 }catch{return null;}
}

/** Check owner, issuer, expiry, immutable fields, exact canonical signature.
 * This function does not query a database or attest the exchange source. */
export function verifyV175OwnerProspectiveAnchor(
 raw:unknown,ownerId:string,nowMs=Date.now(),
):raw is V175ServerAnchor{
 try{
  const key=getKey();
  if(!key||!uuid(ownerId)||!ms(nowMs)||
     !raw||typeof raw!=="object"||Array.isArray(raw))return false;
  const p=raw as Record<string,unknown>;
  if(Object.keys(p).length!==FIELDS.length||
     FIELDS.some(k=>!Object.hasOwn(p,k))||
     p["kind"]!==V175_ANCHOR_KIND||
     p["version"]!==V175_ANCHOR_VERSION||
     p["keyId"]!=="V175_QA_1"||
     !ms(p["issuedAtMs"])||!ms(p["expiresAtMs"])||
     p["expiresAtMs"]!==p["issuedAtMs"]+V175_ANCHOR_LIFETIME_MS||
     p["issuedAtMs"]>nowMs+5_000||nowMs>p["expiresAtMs"]||
     !supported(p["instrumentId"])||
     !ms(p["decisionAsOfMs"])||
     p["decisionAsOfMs"]>p["issuedAtMs"]||
     p["issuedAtMs"]-p["decisionAsOfMs"]>120_000||
     !ms(p["referenceClosedAtMs"])||
     p["referenceClosedAtMs"]%V175_FOUR_HOURS!==0||
     p["referenceClosedAtMs"]>p["decisionAsOfMs"]||
     !positive(p["referenceClose"])||
     !ms(p["dailyFetchedAtMs"])||!ms(p["fourHourFetchedAtMs"])||
     p["dailyFetchedAtMs"]>p["decisionAsOfMs"]||
     p["fourHourFetchedAtMs"]>p["decisionAsOfMs"]||
     !hexDigest(p["sourceSha256"])||!hexDigest(p["protocolsSha256"])||
     !researchStatus(p["adaptiveTrendStatus"])||
     !researchStatus(p["confirmedBreakoutStatus"])||
     !signedReason(p["adaptiveTrendReason"])||
     !signedReason(p["confirmedBreakoutReason"])||
     !hexDigest(p["ownerTag"])||
     p["provenance"]!=="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"||
     p["storedInOwnerLedger"]!==false||p["hasPaperLink"]!==false||
     p["paperRunId"]!==null||p["realizedPnlUsd"]!==null||
     p["authorizesPaperOrder"]!==false||p["authorizesLiveOrder"]!==false||
     typeof p["anchorId"]!=="string"||
     !/^v175-[0-9a-f]{64}$/.test(p["anchorId"])||
     !hexDigest(p["signature"]))return false;
  const body:AnchorBody={
   kind:V175_ANCHOR_KIND,version:V175_ANCHOR_VERSION,keyId:"V175_QA_1",
   issuedAtMs:p["issuedAtMs"] as number,
   expiresAtMs:p["expiresAtMs"] as number,
   ownerTag:p["ownerTag"] as string,
   instrumentId:p["instrumentId"] as V175Instrument,
   decisionAsOfMs:p["decisionAsOfMs"] as number,
   referenceClosedAtMs:p["referenceClosedAtMs"] as number,
   referenceClose:p["referenceClose"] as number,
   dailyFetchedAtMs:p["dailyFetchedAtMs"] as number,
   fourHourFetchedAtMs:p["fourHourFetchedAtMs"] as number,
   sourceSha256:p["sourceSha256"] as string,
   protocolsSha256:p["protocolsSha256"] as string,
   adaptiveTrendStatus:p["adaptiveTrendStatus"] as V175ResearchStatus,
   adaptiveTrendReason:p["adaptiveTrendReason"] as string,
   confirmedBreakoutStatus:p["confirmedBreakoutStatus"] as V175ResearchStatus,
   confirmedBreakoutReason:p["confirmedBreakoutReason"] as string,
   provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
   storedInOwnerLedger:false,hasPaperLink:false,paperRunId:null,
   realizedPnlUsd:null,authorizesPaperOrder:false,authorizesLiveOrder:false,
   anchorId:p["anchorId"] as string,
  };
  if(body.anchorId!=="v175-"+digest(JSON.stringify((({anchorId,...b})=>b)(body)))||
     p["ownerTag"]!==hmac(key,"v175-owner:"+ownerId.toLowerCase()))return false;
  const expect=hmac(key,"VETO_CHARTS_V175_ANCHOR:"+payloadForSignature(body));
  return timingSafeEqual(Buffer.from(expect,"hex"),
    Buffer.from(p["signature"] as string,"hex"));
 }catch{return false;}
}
