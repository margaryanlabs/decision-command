// COP-002 first tranche: client lifecycle only. Server response must still pass parseChartIntelligence; never send automatically.
export function createChartContextSession() {
  const modes = new Set(["FOLLOW","PIN","INDEPENDENT"]);
  const venues = new Set(["hyperliquid","binance","binance_us"]);
  const intervals = new Set(["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"]);
  let mode="FOLLOW", active=null, pinned=null, pending=null, revision=0;
  const invalidate=()=>{pending=null;revision++;};
  const scope=()=>mode==="FOLLOW"?active:mode==="PIN"?pinned:null;
  function normalize(input) {
    if (!input || !venues.has(input.venue) || !["spot","perp"].includes(input.market_type)
      || !intervals.has(input.timeframe) || !["EXACT","REFERENCE"].includes(input.intent)
      || typeof input.replay!=="boolean" || !Number.isSafeInteger(input.anchor_close_ms)
      || input.anchor_close_ms<1e12 || input.anchor_close_ms>4102444800000
      || !["instrument","base","quote"].every(k=>typeof input[k]==="string" && /^[A-Za-z0-9:._/-]{1,64}$/.test(input[k]))) {
      throw new TypeError("Invalid chart scope");
    }
    return Object.freeze({venue:input.venue,market_type:input.market_type,instrument:input.instrument,base:input.base,quote:input.quote,timeframe:input.timeframe,anchor_close_ms:input.anchor_close_ms,replay:input.replay,intent:input.intent});
  }
  return Object.freeze({
    setActive(input) {
      const next=input===null?null:normalize(input);
      if(JSON.stringify(next)===JSON.stringify(active))return;
      active=next;
      if(mode==="FOLLOW")invalidate();
    },
    setMode(next) {
      if(!modes.has(next))throw new TypeError("Invalid context mode");
      if(next===mode)return;
      if(next==="PIN" && !active)throw new Error("No active chart to pin");
      pinned=next==="PIN"?active:null;
      mode=next;invalidate();
    },
    snapshot(){return Object.freeze({mode,revision,scope:scope()});},
    begin(requestId) {
      const current=scope();
      if(!current || current.replay)return null;
      if(typeof requestId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(requestId))throw new TypeError("Invalid request ID");
      invalidate();
      pending=Object.freeze({revision,request:Object.freeze({version:"chart-intelligence-v1",request_id:requestId,...current})});
      return pending;
    },
    isCurrent(ticket){return pending!==null && ticket===pending;},
    complete(ticket){if(pending===null||ticket!==pending)return false;pending=null;return true;},
    cancel(){invalidate();}
  });
}
