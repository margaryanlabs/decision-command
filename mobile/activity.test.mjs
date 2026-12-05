import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeActivity,filterActivity,activityArgs} from './src/activity.mjs';
import {activityOverview,inboxPageSummary,observerChartTarget,notificationReadState,admittedInboxPage,scopedInboxPage,olderInboxCursor,MAX_INBOX_CURSOR_DEPTH} from './src/notification-center.mjs';
const row={id:'a',market:'BTC',timeframe:'1h',direction:'ABOVE',close_ms:1700000000000,price:'101',level:'100',read_at:null,telegram_status:'DELIVERED'};
test('empty valid archive distinct from malformed',()=>{assert.deepEqual(decodeActivity([]),{rows:[],hasOlder:false});assert.equal(decodeActivity({}),null)});
test('numeric strings parsed and delivery status preserved',()=>{const x=decodeActivity([row]).rows[0];assert.equal(x.price,101);assert.equal(x.telegram,'DELIVERED')});
test('invalid instrument, interval and duplicate rejected',()=>{for(const bad of [{market:'https://example.org'},{timeframe:'7h'}])assert.equal(decodeActivity([{...row,...bad}]),null);assert.equal(decodeActivity([row,row]),null)});
test('future and inconsistent crossings rejected',()=>{assert.equal(decodeActivity([{...row,close_ms:Date.now()+1000000}]),null);assert.equal(decodeActivity([{...row,price:99}]),null)});
test('unknown delivery never declared sent',()=>assert.equal(decodeActivity([{...row,telegram_status:'OTHER'}]).rows[0].telegram,'UNKNOWN'));
test('page bound and cursor',()=>{const rows=Array.from({length:26},(_,i)=>({...row,id:String(i)}));assert.equal(decodeActivity(rows).rows.length,25);assert.equal(decodeActivity(rows).hasOlder,true);assert.equal(decodeActivity([...rows,{...row,id:'extra'}]),null);assert.deepEqual(activityArgs(true,{close:row.close_ms,id:'a'}),{p_unread:true,p_before_close:row.close_ms,p_before_id:'a'})});
test('unread filter and invalid cursor',()=>{const rows=decodeActivity([row,{...row,id:'b',read_at:'2025-01-01T00:00:00Z'}]).rows;assert.equal(filterActivity(rows,true).length,1);assert.equal(activityArgs(false,{id:'x',close:0}),null)});

test('overview distinguishes session counts, server access and unsupported delivery',()=>{const x=activityOverview([{kind:'observer'},{kind:'research'},{kind:'observer'},{kind:'watch'},{kind:'eye'},{kind:'payment'},null],{inboxEnabled:true,verified:false});assert.deepEqual(x.counts,{observer:2,watch:1,research:1,eye:1});assert.equal(x.inbox,'SIGN_IN_REQUIRED');assert.equal(x.push,'NOT_CONNECTED');assert.equal(x.commercial,'NOT_CONNECTED');assert.equal(activityOverview([],{inboxEnabled:true,verified:true}).inbox,'READ_ONLY');assert.equal(activityOverview([],{inboxEnabled:false,verified:true}).inbox,'NOT_ENABLED')});
test('unread count is scoped to page not global or inferred',()=>{assert.deepEqual(inboxPageSummary(decodeActivity([row,{...row,id:'b',read_at:'2025-01-01T00:00:00Z'}])),{visible:2,unread:1,hasOlder:false});assert.deepEqual(inboxPageSummary(decodeActivity(Array.from({length:26},(_,i)=>({...row,id:String(i)})))),{visible:25,unread:25,hasOlder:true});assert.equal(inboxPageSummary(null),null);assert.equal(inboxPageSummary({rows:[{}],hasOlder:false}),null)});
test('only supported native Observer market can link to a chart, no guessed venue or timeframe',()=>{const r={kind:'observer',source:'Hyperliquid PERP',symbol:'ETH',interval:'4h'};assert.deepEqual(observerChartTarget(r),{coin:'ETH'});for(const patch of [{kind:'research'},{source:'Binance.US Spot'},{symbol:'NVDA'},{symbol:'ETHUSDT'}])assert.equal(observerChartTarget({...r,...patch}),null)});
test('read failure states do not become empty inbox success',()=>{for(const state of ['signed-out','restricted','busy','cancelled','superseded','unavailable'])assert.equal(notificationReadState({state}),state);assert.equal(notificationReadState({state:'received'}),'unavailable')});

test('inbox page admission matches unread filter and rejects cursor repetition or future page',()=>{
 const page=decodeActivity([row]);assert.equal(admittedInboxPage(page,true,[]),page);
 assert.equal(admittedInboxPage(decodeActivity([{...row,read_at:'2025-01-01T00:00:00Z'}]),true,[]),null);
 assert.equal(admittedInboxPage(page,false,[{id:'a',close:row.close_ms}]),null);
 assert.equal(admittedInboxPage(page,false,[{id:'z',close:row.close_ms-1}]),null);
 assert.equal(admittedInboxPage({...page,hasOlder:true},false,[]),null);
});
test('owner-epoch page guard and bounded navigation',()=>{
 const page=decodeActivity(Array.from({length:26},(_,i)=>({...row,id:String(i)})));
 assert.equal(scopedInboxPage({epoch:3,page},3,true),page);assert.equal(scopedInboxPage({epoch:3,page},4,true),null);assert.equal(scopedInboxPage({epoch:3,page},3,false),null);
 assert.deepEqual(olderInboxCursor(page,[]),[{close:row.close_ms,id:'24'}]);assert.equal(olderInboxCursor(page,[{id:'24',close:row.close_ms}]),null);
 assert.equal(olderInboxCursor(page,Array.from({length:MAX_INBOX_CURSOR_DEPTH},(_,i)=>({id:'x'+i,close:row.close_ms}))),null);
});
