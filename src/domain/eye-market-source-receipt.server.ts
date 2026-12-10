import {createHash} from "node:crypto";
import {selectEyeMarketUniverse,parseVerifiedEyeMarketReport,type EyeMarketReport} from "./eye-lite-market.ts";
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
const clock=(n:number)=>Number.isSafeInteger(n)&&n>0;
const baseFields=(report:EyeMarketReport)=>report.markets.map(m=>[m.symbol,m.markPx,m.change24hPct,m.volume24hUsd,m.openInterestUsd,m.fundingRate,m.priceObservedAt]);
/** Server receipt binds decoded response text and normalized base fields, not enrichment.
 * A digest is not provider attestation, storage of raw bytes, or data-rights approval. */
export function buildEyeMarketSourceReport(text:string,requestedAt:number,receivedAt:number):EyeMarketReport|null{
 if(typeof text!=="string"||text.length>2_500_000||!clock(requestedAt)||!clock(receivedAt)||receivedAt<requestedAt||receivedAt-requestedAt>6500)return null;
 try{
  const raw:unknown=JSON.parse(text);
  if(!Array.isArray(raw)||raw.length<2||!raw[0]||typeof raw[0]!=="object")return null;
  const markets=selectEyeMarketUniverse(raw[0].universe,raw[1],receivedAt);
  const report:EyeMarketReport={source:"Hyperliquid",observedAt:receivedAt,status:markets.length>=8?"READY":"PARTIAL",upstreamStatus:"CURRENT",markets,disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
  if(!parseVerifiedEyeMarketReport(report,receivedAt))return null;
  const body={schema:"EYE_BASE_SOURCE_RECEIPT_V1" as const,source:"Hyperliquid/metaAndAssetCtxs" as const,requestedAt,receivedAt,selectedCount:markets.length,decodedTextSha256:hash(text),normalizedBaseSha256:hash(JSON.stringify(baseFields(report))),rightsStatus:"UNREVIEWED" as const,providerAttested:false as const};
  return {...report,sourceReceipt:{...body,receiptSha256:hash(JSON.stringify(body))}};
 }catch{return null;}
}
