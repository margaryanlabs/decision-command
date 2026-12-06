import {test} from 'node:test';
import assert from 'node:assert/strict';
import {instrumentRoom,membershipPresentation,catalogPresentation,marketCatalogEmptyState} from './product-presentation.mjs';
test('company instruments route only to valuation; other supported kinds use reference detail',()=>{
 for(const k of ['equity','depositary_receipt'])assert.equal(instrumentRoom(k),'invest');
 for(const k of ['etf','exchange_traded_product','fx_pair','cash_index','spot_reference','commodity_reference','crypto_spot'])assert.equal(instrumentRoom(k),'instrument');
 for(const k of [null,'unknown','perp'])assert.equal(instrumentRoom(k),null);
});
const now=1800000000000,valid={status:{state:'verified',membership:{state:'verified',tier:'PRO',expiresAt:new Date(now+1000).toISOString()}}};
test('only admitted unexpired exact plan is shown',()=>{assert.equal(membershipPresentation(valid,now).tier,'PRO');assert.equal(membershipPresentation(valid,now+1000).tier,null);assert.equal(membershipPresentation({status:{state:'verified',membership:{state:'verified',tier:'HELIX'}}},now).tier,null)});
test('guest and disabled are not mislabeled FREE; verified free is explicit',()=>{assert.equal(membershipPresentation({status:{state:'disabled'}},now).state,'disabled');assert.equal(membershipPresentation({status:{state:'signed-out'}},now).tier,null);assert.equal(membershipPresentation({status:{state:'verified',membership:{state:'verified',tier:'FREE'}}},now).tier,'FREE')});
test('catalog failure cannot relabel retained rows as received or as price data',()=>{assert.equal(catalogPresentation('unavailable',now-1000,now),'retained');assert.equal(catalogPresentation('ready',now-300001,now),'stale');assert.equal(catalogPresentation('ready',now+1000,now),'unavailable');assert.equal(catalogPresentation('ready',now-1000,now),'received');assert.equal(catalogPresentation('idle',null,now),'idle')});

test("partial catalog cannot appear complete and ages normally",()=>{assert.equal(catalogPresentation("partial",now-1000,now),"partial");assert.equal(catalogPresentation("partial",now-300001,now),"stale");assert.equal(catalogPresentation("partial",now+1,now),"unavailable")});

test('timeout and cancel retain a previous snapshot without reporting a fresh catalogue',()=>{
 for(const state of ['timeout','cancelled']){assert.equal(catalogPresentation(state,null,now),state);assert.equal(catalogPresentation(state,now-1000,now),'retained');assert.equal(catalogPresentation(state,now+1,now),state)}
});
test('missing catalogue is not a search result or an empty watchlist',()=>{
 for(const state of ['idle','loading','timeout','cancelled','unavailable'])assert.equal(marketCatalogEmptyState({status:state,hasCatalog:false,category:'watch',query:''}),state);
 assert.equal(marketCatalogEmptyState({status:'ready',hasCatalog:true,category:'watch',query:''}),'watch');
 assert.equal(marketCatalogEmptyState({status:'ready',hasCatalog:true,category:'watch',query:'BTC'}),'no-match');
});
