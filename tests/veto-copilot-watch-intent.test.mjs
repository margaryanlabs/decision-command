import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWatchInstruction,createWatchIntentReview} from '../src/domain/veto-copilot-watch-intent.mjs';
function cases(check){
 const en="Watch BTC on Binance.US Spot 1h for 6 hours: close above 70000; cancel below 68000";
 const ru="Следи за ETH на Binance.US Spot 1h 3 часа: закрытие ниже 2500,5; отмена выше 2600";
 const a=parseWatchInstruction(en),b=parseWatchInstruction(ru);
 check(a.status==="DRAFT_ONLY"&&a.intent.symbol==="BTCUSDT"&&a.intent.direction==="UP"&&a.intent.hours===6,"English explicit");
 check(b.status==="DRAFT_ONLY"&&b.intent.direction==="DOWN"&&b.intent.confirmation===2500.5,"Russian decimal");
 check(a.intent.requiresFreshServerAnchor&&a.intent.delivery==="IN_APP_READ_ONLY"&&Object.isFrozen(a.intent),"not server watch");
 for(const bad of [en.replace("Binance.US","Binance"),en.replace("1h","4h"),en.replace("BTC","DOGE"),en.replace("6 hours","25 hours"),en.replace("6 hours","0 hours"),en.replace("below 68000","above 68000"),en.replace("68000","71000"),en.replace("70000","0"),en+" and open a long",en+" if RSI > 50",en.replace("70000","70,000"),"Watch BTC",en.replace("70000","resistance"),en.replace("close above","touch above")])check(parseWatchInstruction(bad).status==="NEEDS_CLARIFICATION","reject "+bad);
 const r=createWatchIntentReview(),t=r.propose(en,"scope-a");
 check(r.confirm({...t},"scope-a")===null,"identity");
 check(r.confirm(t,"scope-b")===null&&r.confirm(t,"scope-a")===null,"stale never resurrects");
 const t2=r.propose(en,"scope-a");check(r.confirm(t2,"scope-a")?.status==="CONFIRMED_LOCAL_DRAFT","confirm local only");
 check(r.confirm(t2,"scope-a")===null,"one use");
 check(r.current("scope-b")===null,"scope fenced");
 r.cancel();check(r.current("scope-a")===null,"cancel");
 const t3=r.propose(en,"scope-a");r.propose("bad","scope-a");check(r.confirm(t3,"scope-a")===null,"edit invalidates");
}
test('COP-010A bounded watch intent',()=>cases((ok,l)=>assert.ok(ok,l)));
