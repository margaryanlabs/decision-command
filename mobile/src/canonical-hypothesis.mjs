// Mobile display admission for the existing server-published Hypothesis Book.
import {parseBook,parseArchive} from './shared/veto-ai-hypothesis.ts';
const hour=3600000;
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function canonicalHypothesis(market,challenge,scenario,asset,now){
 if(!stamp(now)||!scenario||!market||!challenge)return null;
 const valid=p=>['OBSERVED','HISTORICAL_STALE'].includes(p.state)&&p.decision==='WAIT'&&p.context?.instrument===asset&&p.context?.venue==='binance_us'&&p.context?.market_type==='spot'&&p.context?.quote==='USDT'&&p.context?.timeframe==='1h'&&hash(p.evidence_id)&&hash(p.artifact_id)&&stamp(p.observed_ms)&&stamp(p.available_ms)&&p.observed_ms<=p.available_ms&&p.available_ms<=now;
 if(!valid(market)||!valid(challenge)||challenge.risk_authority!==false||!['state','evidence_id','artifact_id','observed_ms','available_ms'].every(k=>market[k]===challenge[k]))return null;
 const b=parseBook(challenge.hypothesis_book,asset);
 if(!b||b.evidenceId!==market.evidence_id||b.origin!==market.observed_ms||b.known>market.available_ms||b.expires!==scenario.expiresMs||b.direction!==scenario.direction||b.low!==scenario.low||b.high!==scenario.high||b.low!==market.facts?.range_low_24h||b.high!==market.facts?.range_high_24h)return null;
 return Object.freeze({...b,symbol:asset,published:market.available_ms,originalWindowOpen:market.state==='OBSERVED'&&market.available_ms<b.origin+hour&&now<b.origin+hour});
}
export function canonicalOutcome(book,raw,now){
 if(!book)return null;
 const a=parseArchive(raw,book.symbol,now);
 if(!a||!['id','evidenceId','origin','known','expires','low','high','direction'].every(k=>a.book[k]===book[k])||a.published!==book.published)return null;
 return a;
}
