const STEP=3600000;
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const stamp=(x:unknown):x is number=>finite(x)&&Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const kinds=['UP_FIRST','DOWN_FIRST','NO_EXIT'] as const;
const confirm=['FIRST_CLOSE_ABOVE_HIGH','FIRST_CLOSE_BELOW_LOW','ALL_24_CLOSES_INSIDE_INCLUSIVE_RANGE'];
const invalidate=['FIRST_CLOSE_BELOW_LOW_OR_HORIZON_WITHOUT_EXIT','FIRST_CLOSE_ABOVE_HIGH_OR_HORIZON_WITHOUT_EXIT','FIRST_CLOSE_OUTSIDE_RANGE'];
export type Kind=typeof kinds[number];
export type Book={id:string;evidenceId:string;origin:number;known:number;expires:number;low:number;high:number;direction:'UP'|'DOWN'|'FLAT'};
export type Archive={book:Book;published:number;state:'RESOLVED'|'PENDING'|'INCONCLUSIVE_GAP';winner:Kind|null;evaluated:number|null;close:number|null;evidenceId:string|null};
const scopeOK=(x:unknown,symbol:string)=>{const s=obj(x);return !!s&&['BTCUSDT','ETHUSDT','SOLUSDT'].includes(symbol)&&s['instrument']===symbol&&s['venue']==='binance_us'&&s['market_type']==='spot'&&s['quote']==='USDT'&&s['timeframe']==='1h';};
export function parseBook(input:unknown,symbol:string):Book|null{
  const b=obj(input),origin=b?.['origin_ms'],known=b?.['known_at_ms'],expires=b?.['expires_ms'],low=b?.['low'],high=b?.['high'],direction=b?.['primary_direction'],bid=b?.['book_id'],eid=b?.['evidence_id'];
  if(!b||!scopeOK(b['scope'],symbol)||b['version']!=='hypothesis-book-v1'||!id(bid)||!id(eid)||!stamp(origin)||origin%STEP!==0||!stamp(known)||known<origin||known>=origin+2*STEP||!stamp(expires)||expires!==origin+24*STEP||!finite(low)||!finite(high)||low<=0||high<low||(direction!=='UP'&&direction!=='DOWN'&&direction!=='FLAT')||b['probability']!==null||b['expected_value']!==null||b['evidence_sufficiency']!=='DESCRIPTIVE_ONLY'||b['decision']!=='WAIT'||b['grants_execution_authority']!==false||!Array.isArray(b['scenarios'])||b['scenarios'].length!==3)return null;
  for(let i=0;i<kinds.length;i++){
    const s=obj(b['scenarios'][i]);
    if(!s||s['kind']!==kinds[i]||s['status']!=='UNPROVEN'||s['confirmation']!==confirm[i]||s['invalidation']!==invalidate[i]||s['preferred_by_direction_rule']!==(i===0?direction==='UP':i===1?direction==='DOWN':false))return null;
  }
  return {id:bid,evidenceId:eid,origin,known,expires,low,high,direction};
}
export function parseArchive(input:unknown,symbol:string,now:number):Archive|null{
  const a=obj(input),cutoff=a?.['as_of_ms'],published=a?.['published_ms'],b=parseBook(a?.['book'],symbol),o=obj(a?.['outcome']);
  if(!a||!b||!o||!scopeOK(a['scope'],symbol)||a['version']!=='hypothesis-archive-v1'||a['status']!=='OBSERVED'||a['decision']!=='WAIT'||a['grants_execution_authority']!==false||!stamp(now)||!stamp(cutoff)||cutoff>now||cutoff<b.expires||cutoff>=b.expires+2*STEP||!stamp(published)||published<b.known||published>cutoff||o['as_of_ms']!==cutoff||o['book_id']!==b.id||o['decision']!=='WAIT'||o['grants_execution_authority']!==false)return null;
  const state=o['state'],winner=o['winner'],eid=o['evaluated_evidence_id'],evaluated=a['evaluated_ms'],close=a['evaluated_close'];
  if(state==='RESOLVED'){
    if(published>=b.origin+STEP||!stamp(evaluated)||evaluated%STEP!==0||evaluated<=b.origin||evaluated>b.expires||!finite(close)||close<=0||!id(eid)||eid===b.evidenceId)return null;
    if(winner!=='UP_FIRST'&&winner!=='DOWN_FIRST'&&winner!=='NO_EXIT')return null;
    if(winner==='UP_FIRST'?close<=b.high:winner==='DOWN_FIRST'?close>=b.low:winner==='NO_EXIT'?evaluated!==b.expires||close<b.low||close>b.high:true)return null;
    return {book:b,published,state,winner,evaluated,close,evidenceId:eid};
  }
  if((state!=='PENDING'&&state!=='INCONCLUSIVE_GAP')||winner!==null||eid!==null||evaluated!==null||close!==null)return null;
  return {book:b,published,state,winner:null,evaluated:null,close:null,evidenceId:null};
}
