const intervals=Object.freeze(['1m','3m','5m','15m','30m','1h','2h','4h','8h','12h','1d']);
const number=v=>typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v)?Number(v):NaN;
const price=v=>Number.isFinite(v)&&v>=1e-12&&v<=1e12;
const market=v=>typeof v==='string'&&v.length<=50&&/^(?:[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}|@[0-9]{1,6}|PURR\/USDC)$/.test(v)&&!v.includes('..')&&!v.includes('::')&&(!v.startsWith('BINANCE:')||/^BINANCE:(SPOT|USDM):[A-Z0-9]{4,28}$/.test(v));
const date=v=>typeof v==='string'&&v.length<=80&&Number.isFinite(Date.parse(v));
const deliveries=['NOT_QUEUED','PENDING','DELIVERED','UNCERTAIN','FAILED','SKIPPED'];
export function decodeActivity(raw,now=Date.now()){
 if(!Array.isArray(raw)||raw.length>26)return null;
 const seen=new Set(),rows=[];
 for(const x of raw){
  if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.id!=='string'||!x.id||x.id.length>128||seen.has(x.id)||!market(x.market)||!intervals.includes(x.timeframe)||!['ABOVE','BELOW'].includes(x.direction))return null;
  const close=number(x.close_ms),p=number(x.price),level=number(x.level);
  if(!Number.isSafeInteger(close)||close<=0||close>now+60000||!price(p)||!price(level)||(x.direction==='ABOVE'?p<level:p>level)||!(x.read_at===null||date(x.read_at))||!(x.telegram_status===null||typeof x.telegram_status==='string'))return null;
  seen.add(x.id);rows.push({id:x.id,market:x.market,timeframe:x.timeframe,direction:x.direction,close,price:p,level,readAt:x.read_at,telegram:x.telegram_status===null?null:deliveries.includes(x.telegram_status)?x.telegram_status:'UNKNOWN'});
 }
 return {rows:rows.slice(0,25),hasOlder:rows.length>25};
}
export function filterActivity(rows,unread){return unread?rows.filter(x=>x.readAt===null):rows}
export function activityArgs(unread=false,cursor=null){
 if(typeof unread!=='boolean')return null;
 if(cursor!==null&&(!cursor||!Number.isSafeInteger(cursor.close)||cursor.close<=0||typeof cursor.id!=='string'||!cursor.id||cursor.id.length>128))return null;
 return {p_unread:unread,p_before_close:cursor?.close??null,p_before_id:cursor?.id??null};
}
