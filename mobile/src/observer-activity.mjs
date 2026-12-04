// Foreground Observer receipts only. Strictly scoped, bounded, not server alerts.
const durations={"1m":60000,"3m":180000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"8h":28800000,"12h":43200000,"1d":86400000,"1w":604800000};
const directions=["UP","DOWN","RANGE"],sides=["support","resistance"];
const price=v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=1e12;
const stamp=v=>Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
export function observerReceipt(e,now=Date.now()){
 if(!e||typeof e.scope!=="string"||e.scope.length>512||typeof e.id!=="string"||e.id.length>2048||!e.id||!stamp(now)||!stamp(e.from)||!stamp(e.to)||e.to>=now)return null;
 let scope;try{scope=JSON.parse(e.scope)}catch{return null}
 if(!Array.isArray(scope)||scope.length!==5)return null;
 const [venue,kind,symbol,interval,source]=scope,step=typeof interval==="string"&&Object.hasOwn(durations,interval)?durations[interval]:null;
 if(venue!=="hyperliquid"||kind!=="perp"||!["BTC","ETH","SOL"].includes(symbol)||source!=="Hyperliquid/candleSnapshot"||!step||e.to-e.from!==step||now-e.to>step+180000)return null;
 let detail;
 switch(e.kind){
 case "STRUCTURE_DIRECTION_CHANGED":if(!directions.includes(e.before)||!directions.includes(e.after)||e.before===e.after)return null;detail={before:e.before,after:e.after};break;
 case "BOS_CONFIRMED":case "SHIFT_CANDIDATE":
 if(!["UP","DOWN"].includes(e.side)||!price(e.price)||e.source!==source||typeof e.objectId!=="string"||!e.objectId||e.objectId.length>256)return null;detail={side:e.side,price:e.price,objectId:e.objectId};break;
 case "DIRECTION_DISAGREEMENT":
 if(!["UP","DOWN"].includes(e.side)||!["UP","DOWN"].includes(e.direction)||e.side===e.direction||e.source!==source||typeof e.objectId!=="string"||!e.objectId||e.objectId.length>256)return null;detail={side:e.side,direction:e.direction,objectId:e.objectId};break;
 case "ATR_CHANGE":
 if(!price(e.before)||!price(e.after)||!Number.isFinite(e.changePct)||Math.abs(e.changePct)<20||Math.abs(e.changePct-(e.after/e.before-1)*100)>1e-6)return null;detail={before:e.before,after:e.after,changePct:e.changePct};break;
 case "LEVEL_ADDED":case "LEVEL_UPDATED":case "LEVEL_NO_LONGER_DETECTED":
 if(!sides.includes(e.side)||(e.kind==="LEVEL_ADDED"?e.before!==null||!price(e.after):e.kind==="LEVEL_NO_LONGER_DETECTED"?e.after!==null||!price(e.before):!price(e.before)||!price(e.after)))return null;detail={side:e.side,before:e.before,after:e.after};break;
 default:return null;
 }
 return {id:"observer:"+JSON.stringify([JSON.stringify([venue,kind,symbol,interval,source]),e.to,e.kind,detail]),kind:"observer",event:e.kind,symbol,interval,source:"Hyperliquid PERP",from:e.from,close:e.to,observedAt:now,detail};
}
export function eyeReferenceReceipt(draft,now=Date.now()){
 const x=draft?.eyeReference;
 if(!x||!stamp(now)||!stamp(x.observedAt)||x.observedAt>now||now-x.observedAt>180000||!["BTC","ETH","SOL"].includes(x.symbol)||draft.symbol!==x.symbol+"USDT"||x.source!=="Hyperliquid"||!["recent","partial"].includes(x.freshness))return null;
 return {id:"eye:"+x.symbol+":"+x.observedAt,kind:"eye",symbol:x.symbol,interval:null,source:"Hyperliquid PERP",close:null,observedAt:now,sourceObservedAt:x.observedAt,freshness:x.freshness};
}
export function activityFilter(rows,kind="ALL",symbol="ALL"){
 return rows.filter(r=>(kind==="ALL"||r.kind===kind)&&(symbol==="ALL"||r.symbol===symbol||r.symbol===symbol+"USDT"));
}

// UI admission only; neither a server watch nor proof of a hypothesis outcome.
export function admitForegroundObserver(rows,chartVisible,pageVisible){
 return chartVisible===true&&pageVisible===true&&Array.isArray(rows)&&rows.length<=20;
}

// CoPilot projection of existing session records, scoped to the exact chart cutoff.
// Never include a later observation in a pinned historical view or imply a server watch.
export function copilotObserverView(rows,scope,status,mode){
 if(!Array.isArray(rows)||!scope||scope.venue!=='hyperliquid'||scope.market_type!=='perp'||scope.quote!=='USD'||!['BTC','ETH','SOL'].includes(scope.instrument)||scope.base!==scope.instrument||!Object.hasOwn(durations,scope.timeframe)||!stamp(scope.anchor_close_ms)||scope.replay!==false||!['FOLLOW','PIN'].includes(mode))return null;
 const cutoff=scope.anchor_close_ms;
 const seen=new Set(),entries=[];
 for(const r of rows){
  if(!r||typeof r.id!=='string'||seen.has(r.id)||r.symbol!==scope.instrument||r.interval!==scope.timeframe||!stamp(r.close)||!stamp(r.observedAt)||r.close>=r.observedAt||r.close>=cutoff)continue;
  if(r.kind==='observer'){
   if(r.source!=='Hyperliquid PERP'||!['STRUCTURE_DIRECTION_CHANGED','BOS_CONFIRMED','SHIFT_CANDIDATE','DIRECTION_DISAGREEMENT','ATR_CHANGE','LEVEL_ADDED','LEVEL_UPDATED','LEVEL_NO_LONGER_DETECTED'].includes(r.event))continue;
  }else if(r.kind==='watch'){
   if(r.source!=='Charts local watch'||!['ABOVE','BELOW'].includes(r.direction)||!price(r.level)||![1,2].includes(r.bars))continue;
  }else continue;
  seen.add(r.id);entries.push(r);
 }
 entries.sort((a,b)=>b.close-a.close||b.observedAt-a.observedAt||a.id.localeCompare(b.id));
 const counts={observer:entries.filter(r=>r.kind==='observer').length,watch:entries.filter(r=>r.kind==='watch').length};
 return {mode,status:mode==='PIN'?'PINNED':['CHART_READY','PAUSED','DEGRADED','OFFLINE'].includes(status)?status:'DEGRADED',counts,entries:entries.slice(0,3)};
}
