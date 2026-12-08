import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(JSON.stringify(x),'utf8').digest('hex');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const nonnegative=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
/** Projection of trusted internal QA output only; digest consistency is not source attestation. */
export function projectSentinelLiquidityEvidence(result,symbol,now){
 const boundary={component:'LCX',admission:'NOT_ADMITTED',rightsStatus:'UNREVIEWED',providerAttested:false,score:null,probability:null,tradeAuthorized:false};
 const fail=reason=>({...boundary,status:'UNAVAILABLE',reason,reference:null});
 const o=result?.observation,c=result?.eyeContext;
 if(!stamp(now)||typeof symbol!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,21}$/.test(symbol)||result?.status!=='OBSERVED'||result.component!=='LCX'||result.source!=='Hyperliquid/l2Book'||result.admission!=='NOT_ADMITTED'||result.rightsStatus!=='UNREVIEWED'||result.providerAttested!==false||result.tradeAuthorized!==false||result.score!==null||result.probability!==null||!o||!c)return fail('OBSERVATION_REQUIRED');
 if(o.schema!=='SENTINEL_L2_OBSERVATION_V1'||o.symbol!==symbol||c.symbol!==symbol||c.source!=='Hyperliquid/metaAndAssetCtxs'||c.instrumentType!=='PERPETUAL'||c.rightsStatus!=='UNREVIEWED'||c.providerAttested!==false||c.hashesVerified!==false||!sha(c.receiptSha256)||o.rightsStatus!=='UNREVIEWED'||o.providerAttested!==false)return fail('CONTEXT_MISMATCH');
 if(![o.requestedAt,o.receivedAt,o.sourceTime,c.observedAt].every(stamp)||c.observedAt>o.requestedAt||o.requestedAt>o.receivedAt||o.receivedAt-o.requestedAt>6500||o.sourceTime>o.receivedAt||o.receivedAt>now||now-o.receivedAt>15000||now-o.sourceTime>15000||now-c.observedAt>180000)return fail('STALE_OR_INVALID_CLOCK');
 const side=x=>x&&Number.isInteger(x.returnedLevels)&&x.returnedLevels>=1&&x.returnedLevels<=20&&Number.isInteger(x.inBandLevels)&&x.inBandLevels>=0&&x.inBandLevels<=x.returnedLevels&&nonnegative(x.visibleQuote)&&typeof x.bandCovered==='boolean';
 const b=o.bid,a=o.ask,m=o.metrics;
 if(o.bandBps!==25||!nonnegative(o.mid)||o.mid===0||!nonnegative(o.bestBid)||o.bestBid===0||!nonnegative(o.bestAsk)||o.bestAsk<=o.bestBid||!side(b)||!side(a)||!m||!nonnegative(m.spreadBps)||m.spreadBps===0||!sha(o.decodedTextSha256)||!sha(o.receiptSha256))return fail('INVALID_OBSERVATION');
 const covered=b.bandCovered&&a.bandCovered,total=b.visibleQuote+a.visibleQuote;
 if(!Number.isFinite(total)||m.nearTouchBidQuote!==(b.bandCovered?b.visibleQuote:null)||m.nearTouchAskQuote!==(a.bandCovered?a.visibleQuote:null)||m.depthImbalance!==(covered&&total>0?(b.visibleQuote-a.visibleQuote)/total:null)||result.reason!==(covered?'DESCRIPTIVE_ONLY':'TRUNCATED_BAND'))return fail('INVALID_COVERAGE');
 const {receiptSha256,...body}=o;
 try{if(digest(body)!==receiptSha256)return fail('RECEIPT_DIGEST_MISMATCH');}catch{return fail('RECEIPT_DIGEST_MISMATCH');}
 const copySide=x=>({returnedLevels:x.returnedLevels,inBandLevels:x.inBandLevels,visibleQuote:x.visibleQuote,bandCovered:x.bandCovered});
 return {...boundary,status:'REFERENCE',reason:result.reason,reference:{symbol,source:result.source,instrumentType:c.instrumentType,sourceTime:o.sourceTime,receivedAt:o.receivedAt,bandBps:o.bandBps,bid:copySide(b),ask:copySide(a),metrics:{spreadBps:m.spreadBps,nearTouchBidQuote:m.nearTouchBidQuote,nearTouchAskQuote:m.nearTouchAskQuote,depthImbalance:m.depthImbalance},receipt:{decodedTextSha256:o.decodedTextSha256,receiptSha256,observationDigestConsistent:true,rawSourceVerified:false,eyeContextSha256:c.receiptSha256,eyeObservedAt:c.observedAt,eyeContextHashesVerified:false}}};
}
