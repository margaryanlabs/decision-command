// COP-010A: explicit bounded RU/EN grammar; never create a watch or execute commands.
export function parseWatchInstruction(input){
 const fail=reason=>Object.freeze({status:"NEEDS_CLARIFICATION",reason});
 if(typeof input!=="string"||input.length>300||/[\r\n\u0000-\u001f]/.test(input))return fail("FORMAT");
 const s=input.trim().replace(/\s+/g," ").toLowerCase();
 // Full consumption, explicit independent source and strict opposite boundaries.
 // Not a general NLP agent; unsupported clauses cannot be silently dropped.
 const en=/^watch (btc|eth|sol)(?:usdt)? on binance\.us spot 1h for ([0-9]{1,2}) hours?: close (above|below) ([0-9]{1,12}(?:\.[0-9]{1,8})?); cancel (below|above) ([0-9]{1,12}(?:\.[0-9]{1,8})?)\.?$/;
 const ru=/^следи за (btc|eth|sol)(?:usdt)? на binance\.us spot 1h ([0-9]{1,2}) (?:час|часа|часов): закрытие (выше|ниже) ([0-9]{1,12}(?:[.,][0-9]{1,8})?); отмена (ниже|выше) ([0-9]{1,12}(?:[.,][0-9]{1,8})?)\.?$/;
 const m=en.exec(s)||ru.exec(s);
 if(!m)return fail("FORMAT");
 const [,base,h,side,c,opposite,i]=m;
 const up=side==="above"||side==="выше";
 if(up?!(opposite==="below"||opposite==="ниже"):!(opposite==="above"||opposite==="выше"))return fail("DIRECTION");
 const confirmation=Number(c.replace(",",".")),invalidation=Number(i.replace(",",".")),hours=Number(h);
 if(!Number.isFinite(confirmation)||!Number.isFinite(invalidation)||confirmation<=0||invalidation<=0||confirmation>1e12||invalidation>1e12||!(up?confirmation>invalidation:confirmation<invalidation))return fail("LEVELS");
 if(!Number.isInteger(hours)||hours<1||hours>24)return fail("DURATION");
 return Object.freeze({status:"DRAFT_ONLY",intent:Object.freeze({version:"copilot-watch-intent-v1",symbol:base.toUpperCase()+"USDT",venue:"binance_us",market_type:"spot",timeframe:"1h",direction:up?"UP":"DOWN",confirmation,invalidation,hours,trigger:"CLOSED_CANDLE_STRICT",delivery:"IN_APP_READ_ONLY",requiresFreshServerAnchor:true})});
}
export function createWatchIntentReview(){
 let pending=null,confirmed=null;
 return Object.freeze({
  propose(input,scopeKey){pending=null;confirmed=null;const result=parseWatchInstruction(input);if(result.status!=="DRAFT_ONLY"||typeof scopeKey!=="string"||!scopeKey)return result.status==="DRAFT_ONLY"?Object.freeze({status:"NEEDS_CLARIFICATION",reason:"CONTEXT"}):result;pending=Object.freeze({status:"DRAFT_ONLY",intent:result.intent,scopeKey});return pending;},
  cancel(){pending=null;confirmed=null;},
  confirm(ticket,scopeKey){if(!pending||ticket!==pending)return null;const selected=pending;pending=null;if(selected.scopeKey!==scopeKey)return null;confirmed=Object.freeze({status:"CONFIRMED_LOCAL_DRAFT",intent:selected.intent,scopeKey});return confirmed;},
  current(scopeKey){return confirmed?.scopeKey===scopeKey?confirmed:null;}
 });
}
