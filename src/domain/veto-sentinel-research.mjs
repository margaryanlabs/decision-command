// Research only. Trusted server adapter must verify source bytes, identity and rights before calling. No IO, auth, execution or calibrated score.
const profiles=Object.freeze({
  "CRYPTO_SPOT": [
    "crypto",
    "spot"
  ],
  "CRYPTO_PERPETUAL": [
    "crypto",
    "perpetual"
  ],
  "CRYPTO_FUTURE": [
    "crypto",
    "future"
  ],
  "FX_SPOT": [
    "fx",
    "spot"
  ],
  "FX_FUTURE": [
    "fx",
    "future"
  ],
  "EQUITY": [
    "equity",
    "spot"
  ],
  "EQUITY_INDEX": [
    "index",
    "index"
  ],
  "INDEX_FUTURE": [
    "index",
    "future"
  ],
  "PRECIOUS_METAL": [
    "commodity",
    "spot"
  ],
  "COMMODITY_FUTURE": [
    "commodity",
    "future"
  ],
  "ETF": [
    "etf",
    "spot"
  ],
  "FIXED_INCOME": [
    "fixed_income",
    "spot"
  ],
  "RATE_DERIVATIVE": [
    "rate",
    "future"
  ],
  "OPTION": [
    "option",
    "option"
  ],
  "PORTFOLIO": [
    "portfolio",
    "portfolio"
  ]
});
for(const pair of Object.values(profiles))Object.freeze(pair);
function nonempty(x){return typeof x==="string"&&x.trim().length>0}

function finite(x){return typeof x==="number"&&Number.isFinite(x)}

function pos(x){return finite(x)&&x>0}

function time(x){return Number.isSafeInteger(x)&&x>0}

function admit(e,cutoff,maxAgeMs,scope="RESEARCH"){
 if(!e||!time(cutoff)||!time(maxAgeMs)||!["RESEARCH","COMMERCIAL_DISPLAY"].includes(scope))return "INVALID_CONTRACT";
 const p=Object.hasOwn(profiles,e.profile)?profiles[e.profile]:null;
 if(!p||e.assetClass!==p[0]||e.marketType!==p[1]||e.identityConfirmed!==true||
 ![e.instrumentId,e.venue,e.quoteCurrency,e.session,e.calendar,e.contractSpecId,e.sourceId,e.evidenceId,e.revision,e.rightsReceiptId].every(nonempty)||
 !/^[a-f0-9]{64}$/.test(e.rawDataHash||"")||!["PARTIAL","SOURCE_COMPLETE"].includes(e.coverage))return "INVALID_CONTRACT";
 if(e.rights?.research!==true||(scope==="COMMERCIAL_DISPLAY"&&e.rights?.commercialDisplay!==true))return "RIGHTS_UNVERIFIED";
 if(![e.eventAt,e.observedAt,e.availableAt].every(time)||e.eventAt>e.observedAt||e.observedAt>e.availableAt)return "INVALID_CLOCKS";
 if(e.availableAt>cutoff)return "POST_CUTOFF";
 if(cutoff-e.eventAt>maxAgeMs)return "STALE";
 return "ADMITTED";
}

function empty(reason){return {state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,modelVersion:"sentinel-research-v0.1"}}

function result(e,metrics,reason){return {state:"OBSERVED_FEATURES",reason,score:null,tradeAuthorized:false,modelVersion:"sentinel-research-v0.1",instrumentId:e.instrumentId,venue:e.venue,quoteCurrency:e.quoteCurrency,coverage:e.coverage,evidenceId:e.evidenceId,availableAt:e.availableAt,metrics}}

function projectLiquidity(e,book,cutoff,maxAgeMs){
 const a=admit(e,cutoff,maxAgeMs);if(a!=="ADMITTED")return empty(a);
 if(e.sourceId!=="HYPERLIQUID_L2"||e.venue!=="hyperliquid"||!["CRYPTO_SPOT","CRYPTO_PERPETUAL"].includes(e.profile)||!["USD","USDC"].includes(e.quoteCurrency))return empty("UNSUPPORTED_L2_SOURCE");
 if(!book||book.instrumentId!==e.instrumentId||book.evidenceId!==e.evidenceId||book.quoteCurrency!==e.quoteCurrency||book.venue!=="HYPERLIQUID_L2"||book.state!=="OBSERVED"||book.reason!=="REPEATED_L2_SNAPSHOTS"||book.snapshotCount!==3||book.bandBps!==50||book.observedTo!==e.eventAt||!time(book.observedFrom)||book.observedFrom>=book.observedTo||book.observedTo-book.observedFrom>15000||book.exchangeWide!==false||book.tradingAuthorized!==false)return empty("L2_NOT_VERIFIED");
 const b=book.bidQuoteWithinBand,s=book.askQuoteWithinBand;
 if(!finite(b)||b<0||!finite(s)||s<0||!pos(b+s)||!pos(book.spreadBps)||book.spreadBps>=10000)return empty("INVALID_L2_METRICS");
 return result(e,{nearTouchBidQuote:b,nearTouchAskQuote:s,spreadBps:book.spreadBps,depthBandBps:50,depthImbalance:(b-s)/(b+s)},"CANCELLABLE_RESTING_DEPTH_NOT_EXECUTION");
}

function leverageFeatures(e,input,cutoff,maxAgeMs){
 const a=admit(e,cutoff,maxAgeMs);if(a!=="ADMITTED")return empty(a);
 if(!["CRYPTO_PERPETUAL","CRYPTO_FUTURE"].includes(e.profile))return empty("UNSUPPORTED_LEVERAGE_MODEL");
 if(e.observationKind!=="OI_VOLUME_WINDOW"||e.sourceId==="HYPERLIQUID_L2"||input?.sourceId!==e.sourceId||input?.observationKind!==e.observationKind)return empty("OBSERVATION_KIND_MISMATCH");
 if(!input||input.evidenceId!==e.evidenceId||input.instrumentId!==e.instrumentId||input.quoteCurrency!==e.quoteCurrency||input.venue!==e.venue||input.oiUnit!=="QUOTE_NOTIONAL"||input.volumeUnit!=="QUOTE_NOTIONAL"||input.oiAt!==e.eventAt||input.volumeEnd!==e.eventAt||!time(input.volumeStart)||input.volumeEnd<=input.volumeStart||!finite(input.oi)||input.oi<0||!pos(input.volume))return empty("INCOMPATIBLE_OI_VOLUME");
 const ratio=input.oi/input.volume;if(!finite(ratio))return empty("NONFINITE_RATIO");
 const funding=input.funding===undefined?null:input.funding;
 if(funding!==null&&(!finite(funding.rate)||!time(funding.intervalMs)||funding.at!==e.eventAt||e.profile!=="CRYPTO_PERPETUAL"))return empty("INVALID_FUNDING");
 return result(e,{oiToTrailingVolume:ratio,volumeWindowMs:input.volumeEnd-input.volumeStart,fundingRate:funding?.rate??null,fundingIntervalMs:funding?.intervalMs??null},"PROXY_NOT_ACTUAL_LEVERAGE_OR_SIDE");
}

function positioningFeatures(e,flow,cutoff,maxAgeMs){
 const a=admit(e,cutoff,maxAgeMs);if(a!=="ADMITTED")return empty(a);
 if(!["CRYPTO_SPOT","CRYPTO_PERPETUAL","CRYPTO_FUTURE"].includes(e.profile))return empty("UNSUPPORTED_POSITIONING_MODEL");
 if(e.observationKind!=="AGGRESSOR_FLOW_WINDOW"||e.sourceId==="HYPERLIQUID_L2"||flow?.sourceId!==e.sourceId||flow?.observationKind!==e.observationKind)return empty("OBSERVATION_KIND_MISMATCH");
 if(!flow||flow.instrumentId!==e.instrumentId||flow.venue!==e.venue||flow.evidenceId!==e.evidenceId||flow.quoteCurrency!==e.quoteCurrency||flow.unit!=="QUOTE_NOTIONAL"||flow.method!=="OBSERVED_AGGRESSOR_SIDE"||flow.end!==e.eventAt||!time(flow.start)||flow.start>=flow.end||!finite(flow.buy)||flow.buy<0||!finite(flow.sell)||flow.sell<0||!pos(flow.buy+flow.sell))return empty("FLOW_NOT_VERIFIED");
 return result(e,{aggressorImbalance:(flow.buy-flow.sell)/(flow.buy+flow.sell),windowMs:flow.end-flow.start},"AGGRESSOR_FLOW_NOT_POSITION_INVENTORY");
}
export {profiles,admit,projectLiquidity,leverageFeatures,positioningFeatures};
