/** Research join of independently indexed Binance USD-M OI and closed trade
 * kline captures. A source semantics approval is mandatory; a connector result
 * or an inferred ratio of base to quote does not establish denomination.
 * No capture, licensing, registry or trading authority is created here. */
import {createHash} from "node:crypto";
import {decodeBinanceFlow} from "./binance-flow.mjs";
import {leverageFeatures} from "../../src/domain/veto-sentinel-research.mjs";
const stamp=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const dec=x=>typeof x==="string"&&/^[0-9]{1,20}(?:\.[0-9]{1,18})?$/.test(x)?Number(x):NaN;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,commercialReady:false});
const scopeKeys=["instrumentId","providerSymbol","venue","quoteCurrency","profile","marketType","contractType","contractSpecId","interval"];
const same=(a,b)=>scopeKeys.every(k=>str(a?.[k])&&a[k]===b?.[k]);
function unpack(bytes,index,grant,cutoff){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>262144||!index||!hash(index.rawSha256)||!hash(index.evidenceId)||!str(index.revision)||!stamp(index.eventAt)||!stamp(index.observedAt)||!stamp(index.admittedAt)||index.eventAt>index.observedAt||index.observedAt>index.admittedAt||index.admittedAt>cutoff)return null;
 if(!grant||grant.sourceId!==index.sourceId||grant.observationKind!==index.observationKind||grant.rightsReceiptId!==index.rightsReceiptId||!str(grant.rightsReceiptId)||grant.research!==true||!stamp(grant.validFrom)||!stamp(grant.validUntil)||grant.validFrom>index.eventAt||grant.validUntil<=cutoff)return null;
 const copy=Buffer.from(bytes);
 if(createHash("sha256").update(copy).digest("hex")!==index.rawSha256)return null;
 try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(copy))}catch{return null}
}
export function joinedBinanceLeverage(oiBytes,oiIndex,oiGrant,klineBytes,klineIndex,klineGrant,approval,cutoff,maxAgeMs){
 if(!stamp(cutoff)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0||!same(oiIndex,klineIndex)||oiIndex.eventAt!==klineIndex.eventAt||oiIndex.evidenceId===klineIndex.evidenceId||cutoff-oiIndex.eventAt>maxAgeMs)return fail("UNALIGNED_OR_STALE_CONSTITUENTS");
 if(oiIndex.sourceId!=="BINANCE_USDM_OI_STATISTICS"||oiIndex.observationKind!=="OI_STATISTIC"||klineIndex.sourceId!=="BINANCE_USDM_TRADE_KLINE"||klineIndex.observationKind!=="AGGRESSOR_FLOW_WINDOW")return fail("WRONG_SOURCE_KIND");
 // Caller must obtain this policy from independent server registry; these
 // checks validate binding, not the authenticity of the approval.
 if(!approval||!same(approval,oiIndex)||approval.oiSourceId!==oiIndex.sourceId||approval.volumeSourceId!==klineIndex.sourceId||approval.oiValueField!=="sumOpenInterestValue"||approval.oiUnit!=="QUOTE_NOTIONAL"||approval.volumeUnit!=="QUOTE_NOTIONAL"||approval.timestampMeaning!=="PERIOD_END"||approval.status!=="RESEARCH_APPROVED"||!str(approval.receiptId)||!stamp(approval.validFrom)||!stamp(approval.validUntil)||approval.validFrom>oiIndex.eventAt||approval.validUntil<=cutoff)return fail("SOURCE_SEMANTICS_NOT_ADMITTED");
 const oi=unpack(oiBytes,oiIndex,oiGrant,cutoff),kl=unpack(klineBytes,klineIndex,klineGrant,cutoff);
 if(!oi||!kl)return fail("CONSTITUENT_ARCHIVE_UNADMITTED");
 const d=decodeBinanceFlow(kl,klineIndex);
 if(d.state!=="DECODED_PROVIDER_FIELDS")return fail(d.reason);
 const q=oi.request;
 if(oi.schema!=="sentinel-binance-oi-capture-v1"||q?.host!=="fapi.binance.com"||q.path!=="/futures/data/openInterestHist"||q.symbol!==oiIndex.providerSymbol||q.period!==oiIndex.interval||q.startTime!==oiIndex.eventAt||q.endTime!==oiIndex.eventAt||!stamp(q.startedAt)||q.startedAt<oiIndex.eventAt||!stamp(oi.receivedAt)||oi.receivedAt<q.startedAt||oi.receivedAt!==oiIndex.observedAt||!Array.isArray(oi.rows)||oi.rows.length!==1)return fail("OI_CAPTURE_MISMATCH");
 const row=oi.rows[0],value=dec(row?.sumOpenInterestValue),base=dec(row?.sumOpenInterest),volume=d.feature.buy+d.feature.sell;
 if(row?.symbol!==oiIndex.providerSymbol||row.timestamp!==oiIndex.eventAt||!Number.isFinite(value)||value<0||!Number.isFinite(base)||base<0||(base===0)!==(value===0)||!Number.isFinite(volume)||volume<=0||klineGrant.validFrom>d.feature.start||approval.validFrom>d.feature.start)return fail("OI_VALUE_OR_WINDOW_MISMATCH");
 const availableAt=Math.max(oiIndex.admittedAt,klineIndex.admittedAt),observedAt=Math.max(oiIndex.observedAt,klineIndex.observedAt);
 const manifest=JSON.stringify([oiIndex.evidenceId,oiIndex.rawSha256,oiIndex.revision,oiGrant.rightsReceiptId,klineIndex.evidenceId,klineIndex.rawSha256,klineIndex.revision,klineGrant.rightsReceiptId,approval.receiptId,scopeKeys.map(k=>oiIndex[k]),oiIndex.eventAt,observedAt,availableAt]);
 const digest=createHash("sha256").update(manifest).digest("hex");
 const receipt={...oiIndex,sourceId:"BINANCE_USDM_OI_KLINE_JOIN",observationKind:"OI_VOLUME_WINDOW",assetClass:"crypto",identityConfirmed:true,session:"24x7",calendar:"24x7",coverage:"PARTIAL",rights:{research:true},rightsReceiptId:approval.receiptId,evidenceId:digest,rawDataHash:digest,observedAt,availableAt};
 const f={sourceId:receipt.sourceId,observationKind:receipt.observationKind,evidenceId:digest,instrumentId:receipt.instrumentId,venue:receipt.venue,quoteCurrency:receipt.quoteCurrency,oiUnit:"QUOTE_NOTIONAL",volumeUnit:"QUOTE_NOTIONAL",oiAt:receipt.eventAt,volumeEnd:d.feature.end,volumeStart:d.feature.start,oi:value,volume};
 const result=leverageFeatures(receipt,f,cutoff,maxAgeMs);
 if(result.state!=="OBSERVED_FEATURES")return fail(result.reason);
 return {...result,constituentEvidenceIds:[oiIndex.evidenceId,klineIndex.evidenceId],joinManifestDigest:digest,sourcePublicationAt:null,availabilityMode:"LOCAL_ADMISSION_ONLY",providerAuthenticity:"REQUIRES_TRUSTED_CAPTURE",semanticsApprovalId:approval.receiptId,commercialReady:false,tradeAuthorized:false};
}
