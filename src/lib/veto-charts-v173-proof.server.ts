/**
 * VETO Charts V173 — owner-bound, short-lived SERVER SIGNATURE for a
 * fresh research readout. This is NOT an exchange data signature, durable
 * evidence, a broker instruction, independent validation or Paper linkage.
 *
 * Server-only Node crypto module. Never import it from client components.
 * Key: dedicated VETO_CHARTS_V173_PROOF_KEY_HEX (32 random bytes, hex);
 * no service-role, payment, institutional, publishable or browser key reuse.
 */
import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {evaluateV168Strategy,V168_RESEARCH_RULES,type V168ResearchInput} from
  "../domain/veto-charts-v168-strategy-research.ts";
import type {V172ServerResearchView} from
  "../domain/veto-charts-v172-server-research.ts";

export const V173_PROOF_KIND="VETO_CHARTS_OWNER_SERVER_SOURCE_STAMP_V173" as const;
export const V173_PROOF_VERSION="V173_SOURCE_REVIEW_1" as const;
export const V173_PROOF_TTL_MS=90_000;
export type V173ServerSourceProof={
 kind:typeof V173_PROOF_KIND;
 version:typeof V173_PROOF_VERSION;
 keyId:"V173_QA_1";
 issuedAtMs:number;
 expiresAtMs:number;
 instrumentId:"HYPERLIQUID:PERP:BTC"|"HYPERLIQUID:PERP:ETH";
 asOfMs:number;
 dailyFetchedAtMs:number;
 fourHourFetchedAtMs:number;
 ownerTag:string;
 sourceSha256:string;
 registrySha256:string;
 readoutSha256:string;
 provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED";
 persistedToOwnerLedger:false;
 linkedPaperRunId:null;
 attributablePaperPnlUsd:null;
 authorizesPaperOrder:false;
 authorizesLiveOrder:false;
 proofId:string;
 signature:string;
};

const sha=(data:string)=>createHash("sha256").update(data,"utf8").digest("hex");
const hmac=(key:Buffer,data:string)=>createHmac("sha256",key)
 .update(data,"utf8").digest("hex");
const keyFromServer=():Buffer|null=>{
 const hex=process.env["VETO_CHARTS_V173_PROOF_KEY_HEX"];
 return typeof hex==="string"&&/^[0-9a-fA-F]{64}$/.test(hex)
  ?Buffer.from(hex,"hex"):null;
};
const ownerValid=(s:unknown):s is string=>typeof s==="string"&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const clockValid=(t:unknown):t is number=>typeof t==="number"&&
 Number.isSafeInteger(t)&&t>0;
const digestValid=(t:unknown):t is string=>typeof t==="string"&&
 /^[0-9a-f]{64}$/.test(t);
const supported=(s:unknown):s is V173ServerSourceProof["instrumentId"]=>
 s==="HYPERLIQUID:PERP:BTC"||s==="HYPERLIQUID:PERP:ETH";

/** Construct only a vetted, read-only exact-source server claim.
 * Returns null when independent server secret is missing. */
export function issueV173ServerSourceProof(
 ownerId:string,
 input:V168ResearchInput,
 view:V172ServerResearchView,
 nowMs=Date.now(),
):V173ServerSourceProof|null{
 const key=keyFromServer();
 if(!key||!ownerValid(ownerId)||!clockValid(nowMs)||
    view.status!=="READ_ONLY"||
    !supported(view.instrumentId)||
    view.source!=="HYPERLIQUID_PUBLIC_CANDLES"||
    view.reason!=="SERVER_SOURCE_VERIFIED_STRUCTURALLY"||
    view.ownerAuthenticatedByChartsServer!==true||
    view.persistedToOwnerLedger!==false||
    view.authorizesPaperOrder!==false||view.authorizesLiveOrder!==false||
    view.linkedPaperRunId!==null||view.attributablePaperPnlUsd!==null||
    !view.observations||view.protocols.length!==2||
    !clockValid(view.serverComputedAt)||
    view.serverComputedAt<input.asOf||view.serverComputedAt>nowMs+5_000||
    nowMs-view.serverComputedAt>30_000||
    !view.protocols.every(p=>p.version==="V168_RESEARCH_1" &&
      p.instrumentId===view.instrumentId &&
      p.authorizesPaperOrder===false&&p.authorizesLiveOrder===false)||
    input.costs!==undefined||
    input.instrumentId!==view.instrumentId||
    input.source.instrumentId!==view.instrumentId||
    input.symbol!==(view.instrumentId.endsWith(":BTC")?"BTC":"ETH")||
    input.source.verifiedClosedBars!==true||
    !clockValid(input.asOf)||!clockValid(input.source.dailyFetchedAt)||
    !clockValid(input.source.fourHourFetchedAt)||
    input.source.dailyFetchedAt>input.asOf||
    input.source.fourHourFetchedAt>input.asOf||
    input.asOf>nowMs||nowMs-input.asOf>120_000||
    view.observations.dailySourceFetchedAt!==input.source.dailyFetchedAt||
    view.observations.fourHourSourceFetchedAt!==input.source.fourHourFetchedAt||
    view.observations.dailyClosedBars!==input.daily.length||
    view.observations.fourHourClosedBars!==input.fourHour.length||
    input.source.observedAt!==
      Math.max(input.source.dailyFetchedAt,input.source.fourHourFetchedAt))
   return null;
 try{
  // The signing boundary recomputes the algorithms independently from the
  // input. A caller cannot submit a visually plausible but fabricated readout.
  const results=[
   evaluateV168Strategy(input,"ADAPTIVE_TREND"),
   evaluateV168Strategy(input,"CONFIRMED_BREAKOUT"),
  ];
  if(results.some(x=>x.status==="WITHHELD"||
     x.independentEdgeValidated!==false||
     x.authorizesPaperOrder!==false||x.authorizesLiveOrder!==false||
     x.modeledPnlUsd!==null))return null;
  const canonicalProtocols=results.map(x=>({
   protocol:x.protocol,version:x.version,status:x.status,reason:x.reason,
   regime:x.regime,instrumentId:x.instrumentId,asOf:x.asOf,
   dailyClosedAt:x.dailyClosedAt,fourHourClosedAt:x.fourHourClosedAt,
   dailySma200:x.dailySma200,fourHourAtr14:x.fourHourAtr14,
   observationClose:x.observationClose,
   invalidationReference:x.invalidationReference,
   authorizesPaperOrder:false,authorizesLiveOrder:false,
   independentlyValidated:false,attributablePaperPnlUsd:null,
  }));
  if(JSON.stringify(canonicalProtocols)!==JSON.stringify(view.protocols))
   return null;
  const body={
   kind:V173_PROOF_KIND,version:V173_PROOF_VERSION,
   keyId:"V173_QA_1" as const,
   issuedAtMs:nowMs,expiresAtMs:nowMs+V173_PROOF_TTL_MS,
   instrumentId:view.instrumentId,
   asOfMs:input.asOf,
   dailyFetchedAtMs:input.source.dailyFetchedAt,
   fourHourFetchedAtMs:input.source.fourHourFetchedAt,
   ownerTag:hmac(key,"owner:"+ownerId.toLowerCase()),
   sourceSha256:sha(JSON.stringify(input)),
   registrySha256:sha(JSON.stringify({
    implementation:"V168_RESEARCH_1",rules:V168_RESEARCH_RULES,
    protocols:["ADAPTIVE_TREND","CONFIRMED_BREAKOUT"],
   })),
   readoutSha256:sha(JSON.stringify(view.protocols)),
   provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED" as const,
   persistedToOwnerLedger:false as const,
   linkedPaperRunId:null,attributablePaperPnlUsd:null,
   authorizesPaperOrder:false as const,authorizesLiveOrder:false as const,
  };
  const proofId="v173-"+sha(JSON.stringify(body));
  const signature=hmac(key,"VETO:V173:SOURCE_PROOF:"+proofId);
  return {...body,proofId,signature};
 }catch{return null;}
}

/**
 * Verify against BOTH the server-selected owner and exact source inputs.
 * This cannot independently verify the exchange, only a prior server issue.
 * No key fallback or guest mode, no comparison based on ticker alone.
 */
export function verifyV173ServerSourceProof(
 proof:unknown,ownerId:string,input:V168ResearchInput,
 view:V172ServerResearchView,nowMs=Date.now(),
):boolean{
 try{
  const key=keyFromServer();
  if(!key||!proof||typeof proof!=="object"||Array.isArray(proof)||
     !ownerValid(ownerId)||!clockValid(nowMs))return false;
  const p=proof as Partial<V173ServerSourceProof>;
  if(p.kind!==V173_PROOF_KIND||p.version!==V173_PROOF_VERSION||
     p.keyId!=="V173_QA_1"||!clockValid(p.issuedAtMs)||
     p.issuedAtMs>nowMs+5_000||!clockValid(p.expiresAtMs)||
     p.expiresAtMs!==p.issuedAtMs+V173_PROOF_TTL_MS||
     nowMs>p.expiresAtMs||!supported(p.instrumentId)||
     p.provenance!=="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"||
     p.persistedToOwnerLedger!==false||
     p.linkedPaperRunId!==null||p.attributablePaperPnlUsd!==null||
     p.authorizesPaperOrder!==false||p.authorizesLiveOrder!==false||
     !digestValid(p.sourceSha256)||!digestValid(p.registrySha256)||
     !digestValid(p.readoutSha256)||!digestValid(p.ownerTag)||
     typeof p.proofId!=="string"||!/^v173-[0-9a-f]{64}$/.test(p.proofId)||
     !digestValid(p.signature))return false;
  const expected=issueV173ServerSourceProof(ownerId,input,view,p.issuedAtMs);
  if(!expected)return false;
  // Strict object shape prohibits attaching misleading extra authority fields.
  if(JSON.stringify(proof)!==JSON.stringify(expected))return false;
  return timingSafeEqual(Buffer.from(p.signature,"hex"),
    Buffer.from(expected.signature,"hex"));
 }catch{return false;}
}
