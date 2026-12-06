/** Server-only composition of archive adapters, not an endpoint or an
 * authenticated archive loader. Caller binds operator and trusted indexes.
 * Never accept client-submitted raw captures/rights as authoritative. */
import {archivedBinancePositioning} from "./binance-flow.mjs";
import {joinedBinanceLeverage} from "./binance-leverage.mjs";
import {contextKey,projectSentinelChart} from "../../src/domain/veto-sentinel-chart-reference.mjs";
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const intervals=Object.freeze({"1m":60000,"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000});
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,report:null,commercialReady:false,tradeAuthorized:false});
function match(i,s){return !!i&&i.instrumentId==="BINANCE:USDM:"+s.instrument&&i.providerSymbol===s.instrument&&i.venue==="binance"&&i.quoteCurrency===s.quote&&i.marketType==="perpetual"&&i.profile==="CRYPTO_PERPETUAL"&&i.contractType==="LINEAR"&&i.interval===s.timeframe&&hash(i.evidenceId)}
export function composeBinanceChartResearch(projection,archives,policy,now){
 const key=contextKey(projection),s=projection?.scope;
 if(!key||!stamp(now)||!policy||!Number.isSafeInteger(policy.maxAgeMs)||policy.maxAgeMs<=0||!archives)return fail("INVALID_CONTEXT");
 if(s.replay||projection.focus!==null||projection.remote!=="REFERENCE_ONLY")return fail("FOCUSED_OR_REPLAY_CONTEXT_NOT_SUPPORTED");
 if(s.venue!=="binance"||s.market_type!=="perp"||s.quote!=="USDT"||!["BTC","ETH","SOL"].includes(s.base)||s.instrument!==s.base+"USDT"||projection.source!=="Binance/klines"||!Object.hasOwn(intervals,s.timeframe)||s.anchor_close_ms>now)return fail("UNSUPPORTED_CHART_SCOPE");
 const k=archives.kline,o=archives.oi,cutoff=s.anchor_close_ms,span=intervals[s.timeframe];
 // Most recent candle ending at anchor cannot be known at anchor if its
 // capture was admitted afterward. Only a preceding closed window is allowed.
 if(!k||!match(k.index,s)||!stamp(k.index.eventAt)||k.index.eventAt>cutoff||cutoff-k.index.eventAt>span||!stamp(k.index.observedAt)||!stamp(k.index.admittedAt)||k.index.admittedAt>cutoff||now-k.index.eventAt>policy.maxAgeMs||!stamp(k.grant?.validUntil)||k.grant.validUntil<=now)return fail("KLINE_OUTSIDE_CHART_CUTOFF");
 const rows=[],diagnostics=[];
 const p=archivedBinancePositioning(k.raw,k.normalized,k.index,k.grant,cutoff,policy.maxAgeMs);
 if(p.state==="OBSERVED_FEATURES"){
  rows.push({id:"PDI",state:"OBSERVED_FEATURES",modelVersion:p.modelVersion,observedAt:k.index.observedAt,availableAt:p.availableAt,coverage:"PARTIAL",evidenceIds:[p.evidenceId],values:[{name:"aggressorImbalance",unit:"RATIO",value:p.metrics.aggressorImbalance},{name:"windowMs",unit:"MILLISECONDS",value:p.metrics.windowMs}],score:null,tradeAuthorized:false});
  diagnostics.push({id:"PDI",state:"RESEARCH_FEATURE"});
 }else diagnostics.push({id:"PDI",state:"UNAVAILABLE",reason:p.reason});
 if(o&&match(o.index,s)&&o.index.eventAt===k.index.eventAt&&stamp(o.grant?.validUntil)&&o.grant.validUntil>now&&stamp(archives.semanticsApproval?.validUntil)&&archives.semanticsApproval.validUntil>now){
  const l=joinedBinanceLeverage(o.raw,o.index,o.grant,k.raw,k.index,k.grant,archives.semanticsApproval,cutoff,policy.maxAgeMs);
  if(l.state==="OBSERVED_FEATURES"){
   rows.push({id:"LVI",state:"OBSERVED_FEATURES",modelVersion:l.modelVersion,observedAt:Math.max(k.index.observedAt,o.index.observedAt),availableAt:l.availableAt,coverage:"PARTIAL",evidenceIds:[l.evidenceId,...l.constituentEvidenceIds],values:[{name:"oiToTrailingVolume",unit:"RATIO",value:l.metrics.oiToTrailingVolume},{name:"volumeWindowMs",unit:"MILLISECONDS",value:l.metrics.volumeWindowMs}],score:null,tradeAuthorized:false});
   diagnostics.push({id:"LVI",state:"RESEARCH_FEATURE"});
  }else diagnostics.push({id:"LVI",state:"UNAVAILABLE",reason:l.reason});
 }else diagnostics.push({id:"LVI",state:"UNAVAILABLE",reason:"OI_MISSING_OR_SCOPE_MISMATCH"});
 if(!rows.length)return {...fail("NO_ADMITTED_ARCHIVE_FEATURES"),diagnostics};
 // Both components are based on same closed period; actual receipt clocks
 // are distinct from the period end. No current market or score claim.
 const report={version:"sentinel-public-reference-v1",publicOnly:true,tradeAuthorized:false,score:null,probability:null,contextKey:key,scope:{...s},chartSource:projection.source,periodEnd:k.index.eventAt,asOf:Math.max(...rows.map(x=>x.observedAt)),availableAt:Math.max(...rows.map(x=>x.availableAt)),indicators:rows};
 const view=projectSentinelChart(projection,report,policy,now);
 if(view.state!=="RESEARCH_REFERENCE")return {...fail(view.reason),diagnostics};
 return {state:"RESEARCH_REPORT",report,diagnostics,periodEnd:k.index.eventAt,receiptBasis:"ARCHIVED_CAPTURE_RECOMPUTATION",providerAuthenticity:"REQUIRES_TRUSTED_CAPTURE",commercialReady:false,tradeAuthorized:false};
}
