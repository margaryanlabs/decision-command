// Display-only projection of an existing accepted dialogue receipt. No network or new calculations.
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const finite=v=>typeof v==="number"&&Number.isFinite(v);
export function financialAnswerReadout(reference,asset,reply){
 const r=reference?.research,c=reference?.context,o=c?.observation,i=c?.instrument,s=r?.snapshot;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(asset)||reference?.version!=="received-crypto-research-v1"||reference.sourceVerification!=="SERVER_REPORTED"||reference.authorizesTrade!==false||c?.version!=="financial-context-v1"||c.authorizesTrade!==false||c.dataState!=="OBSERVED"||i?.id!=="spot:binance_us:"+asset||i.kind!=="crypto_spot"||i.venue!=="Binance.US Spot"||i.currency!=="USDT"||i.symbol+"USDT"!==asset||!o||o.instrumentId!==i.id||o.source!=="binance_us_spot_klines"||o.interval!=="1h"||o.observationKind!=="CLOSED_BAR"||!hash(o.evidenceId))return null;
 if(![o.observedMs,o.availableMs,c.cutoffMs,reference.receivedMs].every(stamp)||o.observedMs%3600000!==0||!(o.observedMs<=o.availableMs&&o.availableMs<=c.cutoffMs&&c.cutoffMs<=reference.receivedMs)||reference.receivedMs-o.observedMs>=7200000||reference.receivedMs-c.cutoffMs>120000)return null;
 if(r?.version!=="crypto-research-v1"||r.authorizesTrade!==false||r.state!=="OBSERVED"||r.decision!=="WAIT"||r.instrumentId!==i.id||r.receiptId!==o.evidenceId||r.cutoffMs!==c.cutoffMs||!hash(r.artifactId)||!s||s.observedMs!==o.observedMs||![s.close,s.return1h,s.return24h].every(finite)||s.close<=0||s.return1h<=-100||s.return24h<=-100)return null;
 const matches=Array.isArray(reply?.evidence)?reply.evidence.filter(e=>e?.tool==="market"):[];
 const m=matches[0]?.payload,k=m?.context;
 if(matches.length!==1||m?.state!=="OBSERVED"||m.decision!=="WAIT"||k?.instrument!==asset||k.venue!=="binance_us"||k.market_type!=="spot"||k.quote!=="USDT"||k.timeframe!=="1h"||m.evidence_id!==o.evidenceId||m.artifact_id!==r.artifactId||m.observed_ms!==o.observedMs||m.available_ms!==o.availableMs||m.facts?.close!==s.close||m.facts?.return_1h_pct!==s.return1h||m.facts?.return_24h_pct!==s.return24h)return null;
 return {asset,close:s.close,return1h:s.return1h,return24h:s.return24h,observedMs:o.observedMs,availableMs:o.availableMs,receivedMs:reference.receivedMs,receiptId:o.evidenceId,source:"Binance.US Spot",decision:"WAIT"};
}
export function formatFinancialNumber(value,ru,percent=false){
 if(!finite(value))return "—";
 // Preserve small nonzero prices/returns instead of displaying a misleading zero.
 const n=new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumSignificantDigits:8,signDisplay:percent?"exceptZero":"auto"}).format(value);
 return percent?n+"%":n;
}
