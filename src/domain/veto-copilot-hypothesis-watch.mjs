// COP-012A: only project a canonical parseBook result; never infer hypothesis proof from Sentinel.
export function prepareHypothesisWatch(book,symbol,scenario,now){
 const fail=reason=>Object.freeze({status:"BLOCKED",reason});
 const stamp=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
 const hash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!book||!hash(book.id)||!hash(book.evidenceId)||!stamp(book.origin)||book.origin%3600000!==0||!stamp(book.known)||book.known<book.origin||book.known>=book.origin+3600000||book.expires!==book.origin+86400000||!stamp(book.expires)||!["UP","DOWN","FLAT"].includes(book.direction)||!Number.isFinite(book.low)||!Number.isFinite(book.high)||!(0<book.low&&book.low<book.high&&book.high<=1e12))return fail("INVALID_BOOK");
 if(scenario!=="UP_FIRST"&&scenario!=="DOWN_FIRST")return fail("UNSUPPORTED_SCENARIO");
 if(!stamp(now)||now<book.known||now>=book.origin+3600000)return fail("ANCHOR_EXPIRED");
 const up=scenario==="UP_FIRST";
 return Object.freeze({status:"PREVIEW_ONLY",scenario,bookId:book.id,requiredAnchor:Object.freeze({evidenceId:book.evidenceId,observedMs:book.origin,expiresMs:book.expires}),intent:Object.freeze({version:"copilot-watch-intent-v1",symbol,venue:"binance_us",market_type:"spot",timeframe:"1h",direction:up?"UP":"DOWN",confirmation:up?book.high:book.low,invalidation:up?book.low:book.high,hours:24,trigger:"CLOSED_CANDLE_STRICT",delivery:"IN_APP_READ_ONLY",requiresFreshServerAnchor:true})});
}
export function matchesHypothesisAnchor(required,snapshot,now){
 const a=snapshot?.anchor;
 return !!required&&!!a&&snapshot.monitoring_enabled===true&&Number.isSafeInteger(now)&&a.evidence_id===required.evidenceId&&a.observed_ms===required.observedMs&&required.expiresMs===a.observed_ms+86400000&&now>=a.observed_ms&&now<a.observed_ms+3600000;
}
export function classifyHypothesisArchive(book,archive){
 if(!book||!archive?.book||archive.book.id!==book.id||archive.book.evidenceId!==book.evidenceId||["origin","known","expires","low","high","direction"].some(k=>archive.book[k]!==book[k]))return "DIFFERENT_BOOK";
 if(archive.state==="RESOLVED"&&["UP_FIRST","DOWN_FIRST","NO_EXIT"].includes(archive.winner))return archive.winner;
 if(archive.state==="PENDING")return "PENDING";
 if(archive.state==="INCONCLUSIVE_GAP")return "INCONCLUSIVE_GAP";
 return "UNAVAILABLE";
}
