// COP-002B: native chart projection; local context is NOT server evidence.
export function projectCopilotContext(context, market, source, selection, sliceKey) {
  const fail=reason=>Object.freeze({status:reason});
  if(!context||!market||market.coin!==context.symbol||!["BTC","ETH","SOL"].includes(market.base)||market.dex)return fail("UNSUPPORTED_MARKET");
  const {base,quote,kind,coin}=market;
  let venue,instrument;
  if(market.venue==="Hyperliquid"&&source==="Hyperliquid/candleSnapshot"&&coin===base&&quote==="USD"&&kind==="perp"){
    venue="hyperliquid";instrument=base;
  }else if(market.venue==="Binance"&&source==="Binance/klines"&&quote==="USDT"&&market.binanceSymbol===base+"USDT"&&
    ((kind==="spot"&&market.binanceMarket==="spot"&&coin==="BINANCE:SPOT:"+market.binanceSymbol)||(kind==="perp"&&market.binanceMarket==="usdm"&&coin==="BINANCE:USDM:"+market.binanceSymbol))){
    venue="binance";instrument=market.binanceSymbol;
  }else return fail("UNSUPPORTED_MARKET");
  const rows=context.result?.rows, last=context.result?.lastCloseTime, cutoff=context.asOf;
  if(context.result?.status!=="READY"||!Array.isArray(rows)||!Number.isSafeInteger(last)||last<1e12||
    cutoff!==last+1||rows.at(-1)?.closeTime!==last||typeof sliceKey!=="string"||!sliceKey||typeof context.replaying!=="boolean")return fail("UNVERIFIED_SLICE");
  if(!["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"].includes(context.interval))return fail("UNSUPPORTED_INTERVAL");
  const validPrice=n=>typeof n==="number"&&Number.isFinite(n)&&n>0;
  let focus=null;
  if(selection?.kind==="CANDLE"){
    const matches=rows.filter(r=>r.closeTime===selection.closeTime);
    const r=matches[0];
    if(matches.length!==1||!r||r.closeTime>last||!Number.isSafeInteger(r.openTime)||r.openTime>=r.closeTime||
      ![r.open,r.high,r.low,r.close].every(validPrice)||r.high<Math.max(r.open,r.close,r.low)||r.low>Math.min(r.open,r.close)||
      !Number.isFinite(r.volume)||r.volume<0)return fail("INVALID_SELECTION");
    focus=Object.freeze({kind:"CANDLE",openTime:r.openTime,closeTime:r.closeTime,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume});
  }else if(selection?.kind==="OBJECT"){
    const matches=context.objects.filter(o=>o.id===selection.id);
    const o=matches[0];
    if(matches.length!==1||!o||context.selectedObjectId!==o.id||o.symbol!==coin||o.interval!==context.interval||o.source!==source||
      o.asOf!==cutoff||!Number.isSafeInteger(o.confirmedAt)||o.confirmedAt>last||!validPrice(o.price)||
      !Array.isArray(o.anchors)||!o.anchors.length||o.anchors.length>100||!Array.isArray(o.candleRefs)||o.candleRefs.length>700||
      !Array.isArray(o.evidenceRefs)||o.evidenceRefs.length>100||
      !o.evidenceRefs.every(s=>typeof s==="string"&&s.length<=256)||
      !["support_zone","resistance_zone","trendline","swing","structure_event","fibonacci"].includes(o.kind)||
      !["ACTIVE","BROKEN","CONFIRMED","CANDIDATE"].includes(o.state))return fail("INVALID_SELECTION");
    const closeTimes=new Set(rows.map(r=>r.closeTime));
    if(!o.candleRefs.every(t=>closeTimes.has(t)&&t<=last)||!o.anchors.every(a=>closeTimes.has(a.time)&&closeTimes.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=last&&validPrice(a.price)))return fail("INVALID_SELECTION");
    focus=Object.freeze({kind:"OBJECT",id:o.id,objectKind:o.kind,state:o.state,price:o.price,confirmedAt:o.confirmedAt,anchors:Object.freeze(o.anchors.map(a=>Object.freeze({time:a.time,price:a.price,confirmedAt:a.confirmedAt}))),candleRefs:Object.freeze([...o.candleRefs]),evidenceRefs:Object.freeze([...o.evidenceRefs])});
  }else if(selection!==null)return fail("INVALID_SELECTION");
  const scope=Object.freeze({venue,market_type:kind,instrument,base,quote,timeframe:context.interval,anchor_close_ms:cutoff,replay:context.replaying,intent:"REFERENCE"});
  return Object.freeze({status:"READY_LOCAL",version:"copilot-local-context-v1",scope,sliceKey,focus,source,remote:context.replaying?"REPLAY_BLOCKED":"REFERENCE_ONLY"});
}
export function copilotReferenceRequest(snapshot, explicitConsent) {
  if(explicitConsent!==true||snapshot?.status!=="READY_LOCAL"||snapshot.remote!=="REFERENCE_ONLY"||
    snapshot.focus?.kind==="CANDLE")return null;
  const scope=snapshot.scope;
  if(!scope||scope.replay!==false||!["BTC","ETH","SOL"].includes(scope.base)||
    !["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"].includes(scope.timeframe)||
    !Number.isSafeInteger(scope.anchor_close_ms)||scope.anchor_close_ms<1e12||scope.anchor_close_ms>4102444800000)return null;
  const {venue,market_type,instrument,base,quote,timeframe,anchor_close_ms,replay}=scope;
  if(!(venue==="hyperliquid"&&market_type==="perp"&&instrument===base&&quote==="USD"||
    venue==="binance"&&["spot","perp"].includes(market_type)&&instrument===base+"USDT"&&quote==="USDT"))return null;
  if(snapshot.focus!=null&&snapshot.focus.kind!=="OBJECT")return null;
  // Never transmit focus, local candle data or user objects to the v1 endpoint.
  return Object.freeze({venue,market_type,instrument,base,quote,timeframe,anchor_close_ms,replay,intent:"REFERENCE"});
}

/** A retired Point & Ask selection cannot silently become a different reference. */
export function currentCopilotPoint(point, available, sliceKey, objectId, visibleRows) {
  if(!point||point.retired||available!==true||typeof sliceKey!=="string"||!sliceKey||point.sliceKey!==sliceKey||
    point.objectId!==objectId||!Number.isSafeInteger(point.closeTime)||point.closeTime<1e12||point.closeTime>4102444800000||
    !Array.isArray(visibleRows))return null;
  let matches=0;
  for(const row of visibleRows){
    if(!row||!Number.isSafeInteger(row.closeTime))return null;
    if(row.closeTime===point.closeTime&&++matches>1)return null;
  }
  return matches===1?point:null;
}
