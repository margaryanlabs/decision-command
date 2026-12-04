import {test} from 'node:test';
import assert from 'node:assert/strict';
import {peerChoices,compareMobilePeers} from './invest-peer-view.mjs';
const now=1800000000000;
const receipt=(symbol,cik)=>({symbol,cik,receivedAt:now,annual:[{start:'2025-01-01',end:'2025-12-31',filed:'2026-02-20',url:'https://www.sec.gov/Archives/edgar/data/'+cik+'/123/report.htm',values:{revenue:100,operatingIncome:20,netIncome:10,assets:150,liabilities:60},fcf:15}],quarter:[{end:'2026-03-31'}]});
const a=receipt('AAPL',320193),b=receipt('MSFT',789019);
test('only distinct admitted issuers and annual records reach original engine',()=>{
 assert.deepEqual(peerChoices('AAPL'),['MSFT','NVDA']);assert.deepEqual(peerChoices('TSLA'),[]);
 const r=compareMobilePeers(a,b,now,(x,y,date)=>{assert.equal(x.issuer.cik,320193);assert.equal(y.issuer.cik,789019);assert.equal(x.statements.length,1);assert.equal(x.statements[0].freeCashFlow,15);assert.equal(x.statements[0].filingUrl,a.annual[0].url);assert.equal(date,new Date(now).toISOString().slice(0,10));return {periodGapDays:0}});
 assert.equal(r.periodGapDays,0);
});
test('identity mismatch, future receipt, missing annual scope and engine rejection remain unavailable',()=>{
 for(const peer of [a,{...b,cik:1},{...b,receivedAt:now+1},{...b,annual:[]},receipt('TSLA',1)])assert.equal(compareMobilePeers(a,peer,now,()=>{throw Error('must not invoke')}),null);
 assert.equal(compareMobilePeers(a,b,now,()=>null),null);assert.equal(compareMobilePeers(a,b,now,()=>{throw Error('invalid')}),null);
});
