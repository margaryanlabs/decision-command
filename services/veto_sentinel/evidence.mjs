// Server-only byte integrity boundary; trusted archive index and rights registry required.
import {createHash} from "node:crypto";
const digest=b=>createHash("sha256").update(b).digest("hex");
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const keys=["sourceId","instrumentId","venue","quoteCurrency","contractSpecId","observationKind"];
const kinds=["OI_VOLUME_WINDOW","AGGRESSOR_FLOW_WINDOW"];
const fail=reason=>({state:"WITHHELD",reason,feature:null,tradeAuthorized:false});
export function verifyResearchArchive(raw,normalized,index,grant,cutoff){
 if(!Buffer.isBuffer(raw)||!Buffer.isBuffer(normalized)||!raw.length||raw.length>8388608||!normalized.length||normalized.length>65536||!stamp(cutoff))return fail("INVALID_BYTES");
 if(!index||!keys.every(k=>str(index[k]))||!kinds.includes(index.observationKind)||index.sourceId==="HYPERLIQUID_L2"||!str(index.evidenceId)||!str(index.revision)||!hash(index.rawSha256)||!hash(index.normalizedSha256)||!str(index.rightsReceiptId)||!stamp(index.eventAt)||!stamp(index.observedAt)||!stamp(index.admittedAt)||index.eventAt>index.observedAt||index.observedAt>index.admittedAt||index.admittedAt>cutoff)return fail("UNADMITTED_INDEX");
 if(!grant||grant.sourceId!==index.sourceId||grant.observationKind!==index.observationKind||grant.research!==true||grant.rightsReceiptId!==index.rightsReceiptId||!str(grant.rightsReceiptId)||!stamp(grant.validFrom)||!stamp(grant.validUntil)||grant.validFrom>index.eventAt||grant.validUntil<=cutoff)return fail("RIGHTS_NOT_ADMITTED");
 // Copy buffers before hashing/parsing; do not use caller-supplied decoded data.
 const rawCopy=Buffer.from(raw),normalizedCopy=Buffer.from(normalized);
 if(digest(rawCopy)!==index.rawSha256||digest(normalizedCopy)!==index.normalizedSha256)return fail("HASH_MISMATCH");
 let payload;
 try{payload=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(normalizedCopy));}catch{return fail("INVALID_NORMALIZED_JSON")}
 const e=payload?.receipt,f=payload?.feature;
 if(!e||!f||payload.schema!=="sentinel-normalized-archive-v1"||!keys.every(k=>e[k]===index[k])||!["sourceId","instrumentId","venue","quoteCurrency","observationKind"].every(k=>f[k]===e[k])||e.evidenceId!==index.evidenceId||f.evidenceId!==e.evidenceId||e.revision!==index.revision||e.rawDataHash!==index.rawSha256||e.rightsReceiptId!==grant.rightsReceiptId||e.rights?.research!==true||!stamp(e.eventAt)||!stamp(e.observedAt)||!stamp(e.availableAt)||e.eventAt!==index.eventAt||e.observedAt!==index.observedAt||e.eventAt>e.observedAt||e.observedAt>e.availableAt||e.availableAt!==index.admittedAt||e.eventAt<grant.validFrom)return fail("ARCHIVE_BINDING_MISMATCH");
 // Integrity proves these bytes match the trusted index, not that the
 // normalization is correct or that the provider/license was independently verified.
 return {state:"ARCHIVE_BYTES_MATCH",reason:"PROVIDER_SEMANTICS_REQUIRE_INDEPENDENT_ADAPTER",receipt:e,feature:f,providerSemanticsVerified:false,commercialReady:false,tradeAuthorized:false};
}
