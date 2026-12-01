// COP-009A: classify existing native evidence only; no new structure detector.
export function collectObserverEvents(delta,context,scope,source){
 const from=delta?.earlierTime,to=delta?.currentTime;
 if(delta?.status!=="READY"||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from>=to||context?.replaying!==false||context.result?.status!=="READY"||context.result.lastCloseTime!==to||context.asOf!==to+1||typeof scope!=="string"||!Array.isArray(context.objects)||!Array.isArray(context.result.rows))return [];
 const rows=context.result.rows;
 if(rows.at(-1)?.closeTime!==to||rows.at(-2)?.closeTime!==from)return [];
 const times=new Set(rows.map(r=>r.closeTime)),out=[],ids=new Set();
 const add=(kind,key,data)=>{const id=JSON.stringify([scope,to,kind,key]);if(!ids.has(id)){ids.add(id);out.push(Object.freeze({id,kind,scope,from,to,...data}));}};
 const price=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
 const direction=delta.change?.directionAfter;
 for(const o of context.objects){
  if(o?.kind!=="structure_event"||o.symbol!==context.symbol||o.interval!==context.interval||o.source!==source||o.asOf!==context.asOf||o.confirmedAt!==to||typeof o.id!=="string"||!o.id||o.id.length>256||!price(o.price)||o.price!==rows.at(-1).close||!Array.isArray(o.anchors)||o.anchors.length!==2||!Array.isArray(o.candleRefs)||!o.candleRefs.includes(to)||o.candleRefs.some(t=>!times.has(t)||t>to)||!o.anchors.every(a=>times.has(a.time)&&times.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=to&&price(a.price))||o.anchors[0].confirmedAt>=to||o.anchors[1].time!==to||o.anchors[1].price!==o.price)continue;
  const bos=o.state==="CONFIRMED"&&["BOS_UP","BOS_DOWN"].includes(o.label);
  const shift=o.state==="CANDIDATE"&&["SHIFT? UP","SHIFT? DOWN"].includes(o.label);
  if(!bos&&!shift)continue;
  const side=o.label.endsWith("UP")?"UP":"DOWN";
  add(bos?"BOS_CONFIRMED":"SHIFT_CANDIDATE",o.id,{objectId:o.id,side,price:o.price,source});
  if(bos&&["UP","DOWN"].includes(direction)&&direction!==side)add("DIRECTION_DISAGREEMENT",o.id,{objectId:o.id,side,direction,source});
 }
 const a=delta.before?.atr14,b=delta.after?.atr14;
 if(price(a)&&price(b)){const change=(b/a-1)*100;if(Number.isFinite(change)&&Math.abs(change)>=20)add("ATR_CHANGE","atr14",{before:a,after:b,changePct:change});}
 for(const e of Array.isArray(delta.levelEvents)?delta.levelEvents:[]){
  if(!["ADDED","NO_LONGER_DETECTED","UPDATED"].includes(e?.kind)||!["support","resistance"].includes(e.side))continue;
  const a=e.before?.price??null,b=e.after?.price??null;
  if(e.kind==="ADDED"?a!==null||!price(b):e.kind==="NO_LONGER_DETECTED"?b!==null||!price(a):!price(a)||!price(b))continue;
  add("LEVEL_"+e.kind,JSON.stringify([e.side,a,b]),{side:e.side,before:a,after:b});
 }
 return Object.freeze(out.slice(0,8));
}
