// Display-only projection of the existing financial memory checkpoint.
const H=3600000, statuses=['CONFIRMED_CONDITION','INVALIDATED_CONDITION','EXPIRED_UNRESOLVED','INCONCLUSIVE_GAP','NO_DIRECTION'];
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hour=v=>time(v)&&v%H===0;
const price=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const scope=(p,asset)=>object(p)&&['OBSERVED','HISTORICAL_STALE'].includes(p.state)&&['BTCUSDT','ETHUSDT','SOLUSDT'].includes(asset)&&p.context?.instrument===asset&&p.context?.venue==='binance_us'&&p.context?.market_type==='spot'&&p.context?.quote==='USDT'&&p.context?.timeframe==='1h'&&hash(p.evidence_id)&&hash(p.artifact_id)&&hour(p.observed_ms)&&time(p.available_ms)&&p.available_ms>=p.observed_ms;
export function projectFinancialCheckpoint(p,market,asset){
 if(!scope(p,asset)||p.quality_claim!=='NOT_ESTABLISHED')return null;
 if(market&&['OBSERVED','HISTORICAL_STALE'].includes(market.state)&&(!scope(market,asset)||!['state','evidence_id','artifact_id','observed_ms','available_ms'].every(k=>p[k]===market[k])))return null;
 const c=p.checkpoint,t=p.observed_ms,start=p.coverage_start_ms,gaps=p.missing_hours;
 if(!object(c)||c.version!=='memory-checkpoint-view-v1'||c.scope!=='CHECKPOINT_ONLY'||c.historical_origins_independently_replayed!==false||c.evidence_id!==p.evidence_id||c.observed_ms!==t||!hour(start)||start>t||!count(gaps)||!(c.previous_evidence_id===null?start===t:hash(c.previous_evidence_id)&&c.previous_evidence_id!==c.evidence_id&&start<t&&gaps<(t-start)/H)||!Array.isArray(c.active)||!Array.isArray(c.resolved)||c.active.length>24||c.active.length+c.resolved.length>25||p.active_count!==c.active.length)return null;
 const ids=new Set(),origins=new Set(),receipts=new Set(),counts=Object.fromEntries(statuses.map(s=>[s,0])),rows=[];
 for(const [active,list] of [[true,c.active],[false,c.resolved]])for(const r of list){
  if(!object(r))return null;
  const id=active?r.id:r.hypothesis_id,o=r.origin_ms,e=r.origin_evidence_id,d=r.direction;
  if(!hash(id)||!hash(e)||!hour(o)||o<start||o>t||!hour(r.expires_ms)||r.expires_ms!==o+24*H||ids.has(id)||origins.has(o)||receipts.has(e)||(o===t)!==(e===c.evidence_id)||o<t&&(c.previous_evidence_id===null||o>t-(gaps+1)*H))return null;
  // Only the current origin shares this receipt's daily direction and range.
  if(o===t&&market?.facts){
   const f=market.facts,ret=f.return_24h_pct;
   if(ret!==undefined&&(typeof ret!=='number'||!Number.isFinite(ret)||ret<=-100||d!==(ret>0?'UP':ret<0?'DOWN':'FLAT')))return null;
   if(active&&(f.range_low_24h!==undefined||f.range_high_24h!==undefined)){
    const low=f.range_low_24h,high=f.range_high_24h;
    if(!price(low)||!price(high)||low>high||r.confirmation!==(d==='UP'?high:low)||r.invalidation!==(d==='UP'?low:high))return null;
   }
  }
  ids.add(id);origins.add(o);receipts.add(e);
  if(active){
   if(!['UP','DOWN'].includes(d)||r.expires_ms<=t||!time(r.known_at_ms)||r.known_at_ms<o||r.known_at_ms>=o+2*H||r.known_at_ms>p.available_ms||![r.origin_close,r.confirmation,r.invalidation].every(price)||(d==='UP'?!(r.invalidation<=r.origin_close&&r.origin_close<=r.confirmation):!(r.confirmation<=r.origin_close&&r.origin_close<=r.invalidation))||o<t&&(gaps>0||r.known_at_ms>=t))return null;
   if(o===t&&market?.facts?.close!==undefined&&r.origin_close!==market.facts.close)return null;
   rows.push({id,originEvidence:e,origin:o,expires:r.expires_ms,direction:d,status:'ACTIVE_RECORDED',confirmation:r.confirmation,invalidation:r.invalidation,originClose:r.origin_close});
  }else{
   const s=r.status;
   if(!statuses.includes(s)||!['UP','DOWN','FLAT'].includes(d)||(s==='NO_DIRECTION')!==(d==='FLAT')||(o===t)!==(s==='NO_DIRECTION')||r.evaluation_evidence_id!==c.evidence_id||r.evaluated_ms!==t||!price(r.observed_close)||typeof r.return_pct!=='number'||!Number.isFinite(r.return_pct)||r.return_pct<=-100||(s==='NO_DIRECTION'&&r.return_pct!==0)||(gaps>0&&o<t&&s!=='INCONCLUSIVE_GAP')||(s==='EXPIRED_UNRESOLVED'&&t!==r.expires_ms)||(['CONFIRMED_CONDITION','INVALIDATED_CONDITION'].includes(s)&&t>r.expires_ms))return null;
   if(market?.facts?.close!==undefined&&r.observed_close!==market.facts.close)return null;
   counts[s]++;rows.push({id,originEvidence:e,origin:o,expires:r.expires_ms,direction:d,status:s,evaluationEvidence:r.evaluation_evidence_id,evaluated:t,observedClose:r.observed_close});
  }
 }
 if(!origins.has(t)||!object(p.resolved_now)||Object.keys(p.resolved_now).length!==statuses.length||statuses.some(s=>p.resolved_now[s]!==counts[s]))return null;
 return {symbol:asset,evidenceId:c.evidence_id,previousEvidenceId:c.previous_evidence_id,observed:t,coverageStart:start,gaps,active:c.active.length,resolved:c.resolved.length,rows:rows.sort((a,b)=>b.origin-a.origin),historical:p.state==='HISTORICAL_STALE',scope:'CHECKPOINT_ONLY'};
}
