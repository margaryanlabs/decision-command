// Binance USD-M closed trade-kline research only. Request metadata must be
// captured by the existing trusted adapter; a response row does not carry a symbol.
// No HTTP calls, persistence, exchange credentials or commercial authorization.
import {verifyResearchArchive} from "./evidence.mjs";
import {positioningFeatures} from "../../src/domain/veto-sentinel-research.mjs";
const intervals=Object.freeze({"1m":60000,"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000});
const stamp=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
const decimal=s=>typeof s==="string"&&/^[0-9]{1,20}(?:\.[0-9]{1,18})?$/.test(s)?Number(s):NaN;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,commercialReady:false});
export function decodeBinanceFlow(raw,index){
 if(!raw||raw.schema!=="sentinel-binance-kline-capture-v1"||!index||index.sourceId!=="BINANCE_USDM_TRADE_KLINE"||index.observationKind!=="AGGRESSOR_FLOW_WINDOW"||index.venue!=="binance"||index.quoteCurrency!=="USDT"||index.profile!=="CRYPTO_PERPETUAL"||index.marketType!=="perpetual"||index.contractType!=="LINEAR"||index.providerSymbol!==raw.request?.symbol||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(index.providerSymbol)||index.instrumentId!=="BINANCE:USDM:"+index.providerSymbol||raw.request?.path!=="/fapi/v1/klines"||raw.request?.host!=="fapi.binance.com"||raw.request?.market!=="USD_M"||raw.request?.interval!==index.interval||!Object.hasOwn(intervals,index.interval))return fail("SOURCE_IDENTITY_MISMATCH");
 const span=intervals[index.interval],rows=raw.rows;
 if(!Array.isArray(rows)||rows.length!==1||!Array.isArray(rows[0])||rows[0].length!==12)return fail("INVALID_KLINE_SHAPE");
 const row=rows[0],start=row[0],close=row[6],end=close+1;
 if(!stamp(start)||!stamp(close)||start%span!==0||close!==start+span-1||index.eventAt!==end||raw.request.startTime!==start||raw.request.endTime!==close||!stamp(raw.request.startedAt)||!stamp(raw.receivedAt)||raw.request.startedAt<end||raw.receivedAt<raw.request.startedAt||raw.receivedAt!==index.observedAt||!stamp(index.admittedAt)||index.admittedAt<raw.receivedAt)return fail("NOT_CLOSED_OR_CLOCK_MISMATCH");
 const [o,h,l,c,v,total,buyBase,buy]=[1,2,3,4,5,7,9,10].map(i=>decimal(row[i]));
 if(![o,h,l,c,v,total,buyBase,buy].every(Number.isFinite)||Math.min(o,h,l,c)<=0||h<Math.max(o,l,c)||l>Math.min(o,h,c)||v<=0||total<=0||buyBase>v||buy>total||!Number.isSafeInteger(row[8])||row[8]<=0)return fail("INVALID_KLINE_VALUES");
 return {state:"DECODED_PROVIDER_FIELDS",feature:{sourceId:index.sourceId,observationKind:index.observationKind,instrumentId:index.instrumentId,venue:index.venue,quoteCurrency:index.quoteCurrency,evidenceId:index.evidenceId,unit:"QUOTE_NOTIONAL",method:"OBSERVED_AGGRESSOR_SIDE",start,end,buy,sell:total-buy},publicationAt:null};
}
export function archivedBinancePositioning(rawBytes,normalizedBytes,index,grant,cutoff,maxAgeMs){
 if(!Buffer.isBuffer(rawBytes)||!Buffer.isBuffer(normalizedBytes)||rawBytes.length>8388608||normalizedBytes.length>65536)return fail("INVALID_BYTES");
 const rawCopy=Buffer.from(rawBytes),normalizedCopy=Buffer.from(normalizedBytes);
 const verified=verifyResearchArchive(rawCopy,normalizedCopy,index,grant,cutoff);
 if(verified.state!=="ARCHIVE_BYTES_MATCH")return fail(verified.reason);
 let raw;try{raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(rawCopy));}catch{return fail("INVALID_RAW_CAPTURE")}
 const decoded=decodeBinanceFlow(raw,index);
 if(decoded.state!=="DECODED_PROVIDER_FIELDS")return decoded;
 const e=verified.receipt,f=verified.feature,d=decoded.feature;
 if(grant.validFrom>d.start)return fail("RIGHTS_DO_NOT_COVER_WINDOW");
 if(e.profile!==index.profile||e.marketType!==index.marketType||e.assetClass!=="crypto"||e.eventAt!==index.eventAt||e.observedAt!==index.observedAt||e.coverage!=="PARTIAL"||Object.keys(d).some(k=>f[k]!==d[k]))return fail("NORMALIZATION_MISMATCH");
 const feature=positioningFeatures(e,d,cutoff,maxAgeMs);
 if(feature.state!=="OBSERVED_FEATURES")return fail(feature.reason);
 return {...feature,archiveIntegrity:"MATCHED",normalization:"RECOMPUTED_FROM_CAPTURE",sourcePublicationAt:null,availabilityMode:"LOCAL_ADMISSION_ONLY",providerAuthenticity:"REQUIRES_TRUSTED_CAPTURE",commercialReady:false,tradeAuthorized:false};
}
