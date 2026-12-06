/** Internal worker handoff only. Input must be obtained directly from the
 * existing trusted Python archive loader, never browser/request JSON.
 * The transport and producer authentication are not implemented here. */
import {positioningFeatures} from "../../src/domain/veto-sentinel-research.mjs";
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,commercialReady:false,tradeAuthorized:false});
export function projectNativeSpotFlow(envelope,symbol,cutoff,now,maxAgeMs){
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!stamp(cutoff)||!stamp(now)||cutoff>now||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0)return fail("INVALID_REQUEST");
 if(!envelope||envelope.schema!=="sentinel-native-spot-flow-v1"||!hash(envelope.artifactId)||envelope.sourcePublicationAt!==null||envelope.availabilityMode!=="LOCAL_ADMISSION_ONLY"||envelope.availabilityBasis!=="INDEX_FINISHED_AT_NOT_COMMIT_VISIBILITY"||!stamp(envelope.rightsValidUntil)||envelope.rightsValidUntil<=now||envelope.commercialReady!==false||envelope.tradeAuthorized!==false)return fail("UNADMITTED_HANDOFF");
 const e=envelope.receipt,f=envelope.feature;
 if(!e||!f||e.sourceId!=="binance_us_spot_klines"||e.instrumentId!=="BINANCE_US:SPOT:"+symbol||e.venue!=="binance_us"||e.quoteCurrency!=="USDT"||e.profile!=="CRYPTO_SPOT"||e.assetClass!=="crypto"||e.marketType!=="spot"||e.contractSpecId!=="BINANCE_US_SPOT_"+symbol||e.coverage!=="PARTIAL"||e.session!=="24x7"||e.calendar!=="24x7"||!hash(e.evidenceId)||typeof e.revision!=="string"||!/^[a-f0-9]{40}$/.test(e.revision)||e.rights?.commercialDisplay===true||!stamp(e.eventAt)||!stamp(e.observedAt)||!stamp(e.availableAt)||e.eventAt%3600000!==0||f.start!==e.eventAt-3600000||f.end!==e.eventAt||now-e.eventAt>maxAgeMs||e.availableAt>cutoff)return fail("SCOPE_OR_CLOCK_MISMATCH");
 const v=positioningFeatures(e,f,cutoff,maxAgeMs);
 if(v.state!=="OBSERVED_FEATURES")return fail(v.reason);
 return {...v,artifactId:envelope.artifactId,periodEnd:e.eventAt,observedAt:e.observedAt,sourcePublicationAt:null,availabilityBasis:envelope.availabilityBasis,availabilityMode:envelope.availabilityMode,producerAuthentication:"REQUIRED_NOT_IMPLEMENTED",historicalReplay:false,commercialReady:false,tradeAuthorized:false};
}
