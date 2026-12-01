// UI-only receipt handoff. No provider, network, trading or authorization authority.
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function matchFinancialReference(reference,symbol,market,chart){
 const r=reference,c=r?.context,o=c?.observation,q=r?.research;
 const id="spot:binance_us:"+symbol;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||r?.version!=="received-crypto-research-v1"||r.sourceVerification!=="SERVER_REPORTED"||r.authorizesTrade!==false||c?.authorizesTrade!==false||q?.authorizesTrade!==false||c?.dataState!=="OBSERVED"||q?.state!=="OBSERVED"||c.instrument?.id!==id||q.instrumentId!==id||o?.instrumentId!==id||o.source!=="binance_us_spot_klines"||o.interval!=="1h"||o.observationKind!=="CLOSED_BAR")return null;
 if(!stamp(r.receivedMs)||!stamp(c.cutoffMs)||!stamp(o.observedMs)||!stamp(o.availableMs)||o.observedMs%3600000!==0||o.observedMs>o.availableMs||o.availableMs>c.cutoffMs||c.cutoffMs>r.receivedMs||r.receivedMs-c.cutoffMs>120000||r.receivedMs-o.observedMs>=7200000||q.cutoffMs!==c.cutoffMs)return null;
 if(market?.state!=="OBSERVED"||market.context?.instrument!==symbol||market.context.venue!=="binance_us"||market.context.market_type!=="spot"||market.context.timeframe!=="1h"||market.context.quote!=="USDT"||!hash(o.evidenceId)||!hash(q.artifactId)||o.evidenceId!==market.evidence_id||o.evidenceId!==q.receiptId||q.artifactId!==market.artifact_id||o.observedMs!==market.observed_ms||o.availableMs!==market.available_ms||q.snapshot?.observedMs!==o.observedMs||!Number.isFinite(q.snapshot.close)||q.snapshot.close<=0||q.snapshot.close!==market.facts?.close)return null;
 if(!chart||chart.stale!==false||chart.evidenceId!==o.evidenceId||chart.observedMs!==o.observedMs)return null;
 return r;
}
export function preferMarketSnapshot(old,next){
 if(!old)return next;
 // History is never promoted over an observation received in this session.
 if(!old.archived&&next.archived)return old;
 if(old.archived&&!next.archived)return next;
 if(old.observedMs>next.observedMs)return old;
 // At an identical cutoff, conflicting receipts must not silently replace each other.
 if(old.observedMs===next.observedMs&&(old.evidenceId!==next.evidenceId||(old.financialReference&&!next.financialReference)))return old;
 return next;
}
