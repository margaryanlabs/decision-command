import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareHypothesisWatch,matchesHypothesisAnchor,classifyHypothesisArchive} from '../src/domain/veto-copilot-hypothesis-watch.mjs';
function cases(check){
 const origin=Math.floor(1800000000000/3600000)*3600000,book={id:"b".repeat(64),evidenceId:"a".repeat(64),origin,known:origin+1000,expires:origin+86400000,low:68000,high:70000,direction:"UP"};
 const now=origin+2000,up=prepareHypothesisWatch(book,"BTCUSDT","UP_FIRST",now),down=prepareHypothesisWatch(book,"BTCUSDT","DOWN_FIRST",now);
 check(up.status==="PREVIEW_ONLY"&&up.intent.confirmation===70000&&up.intent.invalidation===68000&&up.intent.hours===24,"up boundary");
 check(down.status==="PREVIEW_ONLY"&&down.intent.confirmation===68000&&down.intent.invalidation===70000,"down boundary");
 check(Object.isFrozen(up.intent)&&Object.isFrozen(up.requiredAnchor)&&up.bookId===book.id,"immutable binding");
 check(prepareHypothesisWatch(book,"BTCUSDT","NO_EXIT",now).reason==="UNSUPPORTED_SCENARIO","no exit not mapped");
 check(prepareHypothesisWatch(book,"BTCUSDT","UP_FIRST",origin+3600000).reason==="ANCHOR_EXPIRED","no late reanchoring");
 check(prepareHypothesisWatch({...book,known:origin+3600000},"BTCUSDT","UP_FIRST",now).reason==="INVALID_BOOK","late availability");
 check(prepareHypothesisWatch({...book,high:book.low},"BTCUSDT","UP_FIRST",now).reason==="INVALID_BOOK","degenerate range");
 const snap={monitoring_enabled:true,anchor:{evidence_id:book.evidenceId,observed_ms:origin}};
 check(matchesHypothesisAnchor(up.requiredAnchor,snap,now),"exact anchor");
 check(!matchesHypothesisAnchor(up.requiredAnchor,{...snap,anchor:{...snap.anchor,evidence_id:"c".repeat(64)}},now),"different evidence");
 check(!matchesHypothesisAnchor(up.requiredAnchor,{...snap,anchor:{...snap.anchor,observed_ms:origin+3600000}},now),"different close");
 check(!matchesHypothesisAnchor(up.requiredAnchor,snap,origin+3600000),"expired");
 check(!matchesHypothesisAnchor(up.requiredAnchor,{...snap,monitoring_enabled:false},now),"disabled");
 check(classifyHypothesisArchive(book,{book:{...book,id:"d".repeat(64)},state:"RESOLVED",winner:"UP_FIRST"})==="DIFFERENT_BOOK","not latest unrelated");
 check(classifyHypothesisArchive(book,{book,state:"RESOLVED",winner:"NO_EXIT"})==="NO_EXIT","canonical no exit");
 check(classifyHypothesisArchive(book,{book,state:"INCONCLUSIVE_GAP",winner:null})==="INCONCLUSIVE_GAP","gap not falsification");
}
test('COP-012A hypothesis bound watch',()=>cases((ok,l)=>assert.ok(ok,l)));
